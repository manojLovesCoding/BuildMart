import { env } from "./config/env.js";
import app from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/prisma.js";
const startServer = async () => {
    try {
        // Connect to PostgreSQL before accepting HTTP requests.
        await connectDatabase();
        const server = app.listen(env.PORT, () => {
            console.log(`BuildMart API running on port ${env.PORT} (${env.NODE_ENV})`);
        });
        let isShuttingDown = false;
        const shutdown = async (signal) => {
            if (isShuttingDown) {
                return;
            }
            isShuttingDown = true;
            console.log(`\n${signal} received. Starting graceful shutdown...`);
            const shutdownTimeout = setTimeout(() => {
                console.error("Graceful shutdown timed out. Closing remaining HTTP connections.");
                server.closeAllConnections();
            }, 10_000);
            shutdownTimeout.unref();
            try {
                // Stop accepting new requests and wait for active requests.
                await new Promise((resolve, reject) => {
                    server.close((error) => {
                        if (error) {
                            reject(error);
                        }
                        else {
                            resolve();
                        }
                    });
                });
                console.log("HTTP server closed successfully.");
            }
            catch (error) {
                console.error("HTTP server shutdown error:", error);
                process.exitCode = 1;
            }
            finally {
                clearTimeout(shutdownTimeout);
                try {
                    await disconnectDatabase();
                }
                catch (error) {
                    console.error("Database shutdown error:", error);
                    process.exitCode = 1;
                }
            }
            console.log("BuildMart shutdown completed.");
        };
        process.on("SIGINT", () => {
            void shutdown("SIGINT");
        });
        process.on("SIGTERM", () => {
            void shutdown("SIGTERM");
        });
        server.on("error", (error) => {
            console.error("BuildMart API server error:", error);
            process.exitCode = 1;
            void shutdown("SERVER ERROR");
        });
    }
    catch (error) {
        console.error("BuildMart startup failed:", error);
        try {
            await disconnectDatabase();
        }
        catch (disconnectError) {
            console.error("Database cleanup error:", disconnectError);
        }
        process.exitCode = 1;
    }
};
void startServer();
