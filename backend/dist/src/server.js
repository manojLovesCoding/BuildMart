import { env } from "./config/env.js";
import app from "./app.js";
const server = app.listen(env.PORT, () => {
    console.log(`BuildMart API running on port ${env.PORT} (${env.NODE_ENV})`);
});
server.on("error", (error) => {
    console.error("BuildMart API server error:", error);
    process.exit(1);
});
