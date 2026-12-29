
"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ArrowRight,
  ShoppingBag,
} from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "@/context/AuthContext";

const loginMotion = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4 },
};

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();

  const submittingRef = useRef(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (submittingRef.current) return;

    const normalizedEmail = email.trim();

    if (!normalizedEmail || !password) {
      toast.error("Please enter your email and password");
      return;
    }

    submittingRef.current = true;

    try {
      setSubmitting(true);

      const user = await login(normalizedEmail, password);

      toast.success(`Welcome back, ${user.name}!`);

      switch (user.role) {
        case "ADMIN":
          router.replace("/admin");
          break;

        case "MANAGER":
          router.replace("/manager");
          break;

        case "EMPLOYEE":
          router.replace("/employee");
          break;

        case "CUSTOMER":
        default:
          router.replace("/dashboard");
          break;
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Login failed");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-100 px-4 py-10">
      <motion.div
        {...loginMotion}
        className="grid w-full max-w-5xl overflow-hidden rounded-3xl bg-white shadow-xl md:grid-cols-2"
      >
        {/* Brand section */}
        <div className="relative hidden flex-col justify-between overflow-hidden bg-orange-600 p-10 text-white md:flex">
          <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full border-[40px] border-orange-500/40" />
          <div className="absolute -bottom-20 -left-20 h-72 w-72 rounded-full bg-orange-500/50" />

          <Link href="/" className="relative z-10 flex items-center gap-3">
            <div className="rounded-xl bg-white p-2 text-orange-600">
              <ShoppingBag size={27} />
            </div>

            <span className="text-2xl font-extrabold tracking-tight">
              BuildMart
            </span>
          </Link>

          <div className="relative z-10 max-w-sm">
            <p className="mb-4 text-sm font-semibold uppercase tracking-[0.2em] text-orange-100">
              Build better. Build smarter.
            </p>

            <h1 className="text-4xl font-bold leading-tight">
              Everything you need to build something great.
            </h1>

            <p className="mt-5 leading-7 text-orange-100">
              Discover quality hardware, plywood, glass, laminates and building
              materials in one place.
            </p>
          </div>

          <p className="relative z-10 text-sm text-orange-100">
            Your trusted hardware shopping destination.
          </p>
        </div>

        {/* Login form */}
        <div className="flex items-center justify-center p-7 sm:p-12">
          <div className="w-full max-w-md">
            <Link
              href="/"
              className="mb-8 inline-flex items-center gap-2 text-xl font-extrabold text-orange-600 md:hidden"
            >
              <ShoppingBag size={25} />
              BuildMart
            </Link>

            <div className="mb-8">
              <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-orange-600">
                Welcome back
              </p>

              <h2 className="text-3xl font-bold text-gray-900">
                Sign in to BuildMart
              </h2>

              <p className="mt-2 text-sm text-gray-500">
                Enter your account details to continue.
              </p>
            </div>

            <form
              onSubmit={handleSubmit}
              className="space-y-5"
              aria-busy={submitting}
            >
              <div>
                <label
                  htmlFor="email"
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Email address
                </label>

                <div className="relative">
                  <Mail
                    size={19}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                  />

                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-gray-200 py-3.5 pl-12 pr-4 text-sm text-gray-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Password
                </label>

                <div className="relative">
                  <LockKeyhole
                    size={19}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400"
                  />

                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-gray-200 py-3.5 pl-12 pr-12 text-sm text-gray-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword((previous) => !previous)
                    }
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    aria-pressed={showPassword}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                aria-busy={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3.5 font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Signing in..." : "Sign in"}

                {!submitting && <ArrowRight size={18} />}
              </button>
            </form>

            <p className="mt-7 text-center text-sm text-gray-500">
              Don&apos;t have an account?{" "}
              <Link
                href="/register"
                className="font-semibold text-orange-600 hover:text-orange-700"
              >
                Create an account
              </Link>
            </p>

            <p className="mt-10 text-center text-xs text-gray-400">
              © {new Date().getFullYear()} BuildMart. All rights reserved.
            </p>
          </div>
        </div>
      </motion.div>
    </main>
  );
}
