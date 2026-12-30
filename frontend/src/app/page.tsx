import Link from "next/link";
import {
  ArrowRight,
  Blocks,
  Drill,
  Hammer,
  Heart,
  Layers3,
  Package,
  PanelsTopLeft,
  ShieldCheck,
  Truck,
  Wrench,
} from "lucide-react";

const categories = [
  {
    name: "Plywood",
    description: "Quality plywood for every project",
    icon: Layers3,
    slug: "plywood",
  },
  {
    name: "Glass",
    description: "Glass products for modern spaces",
    icon: PanelsTopLeft,
    slug: "glass",
  },
  {
    name: "Laminates",
    description: "Stylish surfaces and finishes",
    icon: Blocks,
    slug: "laminates",
  },
  {
    name: "Hardware",
    description: "Essential fittings and accessories",
    icon: Wrench,
    slug: "hardware",
  },
  {
    name: "Tools",
    description: "Tools for professional projects",
    icon: Drill,
    slug: "tools",
  },
];

const benefits = [
  {
    title: "Quality Products",
    description: "Reliable building materials for your projects.",
    icon: ShieldCheck,
  },
  {
    title: "Wide Selection",
    description: "Everything you need in one convenient place.",
    icon: Package,
  },
  {
    title: "Flexible Delivery",
    description: "Choose home delivery or store pickup.",
    icon: Truck,
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-white">
      {/* Navigation */}
      <header className="sticky top-0 z-50 border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-600 text-white">
              <Hammer size={25} />
            </div>

            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-stone-900">
                Build<span className="text-orange-600">Mart</span>
              </h1>
              <p className="text-[10px] font-medium uppercase tracking-[2px] text-stone-500">
                Build better. Live better.
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-8 md:flex">
            <Link href="/" className="text-sm font-semibold text-orange-600">
              Home
            </Link>

            <Link
              href="/products"
              className="text-sm font-medium text-stone-600 transition hover:text-orange-600"
            >
              Products
            </Link>

            <Link
              href="/products?category=plywood"
              className="text-sm font-medium text-stone-600 transition hover:text-orange-600"
            >
              Plywood
            </Link>

            <Link
              href="/products?category=hardware"
              className="text-sm font-medium text-stone-600 transition hover:text-orange-600"
            >
              Hardware
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="hidden rounded-lg px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-100 sm:block"
            >
              Login
            </Link>

            <Link
              href="/products"
              className="rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700"
            >
              Shop Now
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-stone-950">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_30%,rgba(234,88,12,0.24),transparent_35%)]" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 md:py-28 lg:grid-cols-2 lg:px-8">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-orange-400/30 bg-orange-500/10 px-4 py-2 text-sm font-medium text-orange-300">
              <span className="h-2 w-2 rounded-full bg-orange-500" />
              Your trusted building materials store
            </span>

            <h2 className="mt-7 max-w-2xl text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
              Everything You Need to{" "}
              <span className="text-orange-500">Build Better.</span>
            </h2>

            <p className="mt-6 max-w-xl text-base leading-8 text-stone-300 sm:text-lg">
              Discover quality plywood, glass, laminates, hardware and
              professional tools. Get the right materials for every project with
              BuildMart.
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <Link
                href="/products"
                className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-7 py-4 font-semibold text-white shadow-lg shadow-orange-950/30 transition hover:bg-orange-700"
              >
                Explore Products
                <ArrowRight size={19} />
              </Link>

              <Link
                href="/register"
                className="rounded-xl border border-stone-600 px-7 py-4 font-semibold text-white transition hover:border-white hover:bg-white/10"
              >
                Create Account
              </Link>
            </div>

            <div className="mt-12 flex flex-wrap gap-8 border-t border-stone-800 pt-8">
              <div>
                <p className="text-2xl font-bold text-white">Quality</p>
                <p className="mt-1 text-sm text-stone-400">Trusted materials</p>
              </div>

              <div>
                <p className="text-2xl font-bold text-white">Variety</p>
                <p className="mt-1 text-sm text-stone-400">
                  Wide product range
                </p>
              </div>

              <div>
                <p className="text-2xl font-bold text-white">Convenience</p>
                <p className="mt-1 text-sm text-stone-400">Easy ordering</p>
              </div>
            </div>
          </div>

          {/* Hero visual */}
          <div className="relative hidden lg:block">
            <div className="absolute -inset-5 rounded-[40px] bg-orange-600/10 blur-3xl" />

            <div className="relative overflow-hidden rounded-[32px] border border-stone-700 bg-stone-900 p-8">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex min-h-48 flex-col justify-between rounded-2xl bg-orange-600 p-6">
                  <Layers3 size={38} className="text-white" />
                  <div>
                    <p className="text-2xl font-bold text-white">Plywood</p>
                    <p className="mt-1 text-sm text-orange-100">
                      Strong foundations
                    </p>
                  </div>
                </div>

                <div className="flex min-h-48 flex-col justify-between rounded-2xl bg-stone-800 p-6">
                  <PanelsTopLeft size={38} className="text-orange-400" />
                  <div>
                    <p className="text-2xl font-bold text-white">Glass</p>
                    <p className="mt-1 text-sm text-stone-400">
                      Modern finishes
                    </p>
                  </div>
                </div>

                <div className="flex min-h-48 flex-col justify-between rounded-2xl bg-stone-800 p-6">
                  <Wrench size={38} className="text-orange-400" />
                  <div>
                    <p className="text-2xl font-bold text-white">Hardware</p>
                    <p className="mt-1 text-sm text-stone-400">
                      Essential fittings
                    </p>
                  </div>
                </div>

                <div className="flex min-h-48 flex-col justify-between rounded-2xl bg-stone-800 p-6">
                  <Drill size={38} className="text-orange-400" />
                  <div>
                    <p className="text-2xl font-bold text-white">Tools</p>
                    <p className="mt-1 text-sm text-stone-400">
                      Work with precision
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between rounded-2xl border border-stone-700 bg-stone-950 p-5">
                <div>
                  <p className="font-semibold text-white">
                    Your project starts here.
                  </p>
                  <p className="mt-1 text-sm text-stone-400">
                    Explore our complete collection.
                  </p>
                </div>

                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-600 text-white">
                  <ArrowRight size={22} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-orange-600">
              Explore our collection
            </p>

            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-stone-900 sm:text-4xl">
              Shop by Category
            </h2>

            <p className="mt-3 max-w-xl text-stone-500">
              Find the right materials, tools and accessories for your
              construction and interior projects.
            </p>
          </div>

          <Link
            href="/products"
            className="inline-flex items-center gap-2 font-semibold text-orange-600 transition hover:text-orange-700"
          >
            View all products
            <ArrowRight size={18} />
          </Link>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {categories.map((category) => {
            const Icon = category.icon;

            return (
              <Link
                key={category.slug}
                href={`/products?category=${category.slug}`}
                className="group rounded-2xl border border-stone-200 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-xl hover:shadow-orange-950/5"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600 transition group-hover:bg-orange-600 group-hover:text-white">
                  <Icon size={28} />
                </div>

                <h3 className="mt-6 text-lg font-bold text-stone-900">
                  {category.name}
                </h3>

                <p className="mt-2 min-h-10 text-sm leading-6 text-stone-500">
                  {category.description}
                </p>

                <div className="mt-5 flex items-center gap-2 text-sm font-semibold text-orange-600">
                  Explore
                  <ArrowRight
                    size={16}
                    className="transition group-hover:translate-x-1"
                  />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Benefits */}
      <section className="border-y border-stone-200 bg-stone-50">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-sm font-bold uppercase tracking-widest text-orange-600">
              The BuildMart advantage
            </p>

            <h2 className="mt-3 text-3xl font-extrabold text-stone-900">
              A Better Way to Shop Building Materials
            </h2>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {benefits.map((benefit) => {
              const Icon = benefit.icon;

              return (
                <div key={benefit.title} className="text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-orange-600 shadow-sm">
                    <Icon size={30} />
                  </div>

                  <h3 className="mt-5 text-lg font-bold text-stone-900">
                    {benefit.title}
                  </h3>

                  <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-stone-500">
                    {benefit.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Call to action */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-8 rounded-3xl bg-orange-600 px-8 py-12 sm:px-12 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-3xl font-extrabold text-white">
              Ready to start your next project?
            </h2>

            <p className="mt-3 max-w-xl text-orange-100">
              Browse our collection and find the materials you need to bring
              your ideas to life.
            </p>
          </div>

          <Link
            href="/products"
            className="inline-flex shrink-0 items-center gap-3 rounded-xl bg-white px-7 py-4 font-bold text-orange-700 transition hover:bg-orange-50"
          >
            Start Shopping
            <ArrowRight size={19} />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-stone-950 text-stone-300">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
          <div>
            <Link href="/" className="text-2xl font-extrabold text-white">
              Build<span className="text-orange-500">Mart</span>
            </Link>

            <p className="mt-4 max-w-sm text-sm leading-7 text-stone-400">
              Your one-stop destination for quality hardware, plywood, glass,
              laminates and building materials.
            </p>
          </div>

          <div>
            <h3 className="font-bold text-white">Quick Links</h3>

            <div className="mt-4 flex flex-col gap-3 text-sm">
              <Link href="/" className="hover:text-orange-400">
                Home
              </Link>

              <Link href="/products" className="hover:text-orange-400">
                Products
              </Link>

              <Link href="/login" className="hover:text-orange-400">
                Login
              </Link>

              <Link href="/register" className="hover:text-orange-400">
                Create Account
              </Link>
            </div>
          </div>

          <div>
            <h3 className="font-bold text-white">Shop Categories</h3>

            <div className="mt-4 flex flex-col gap-3 text-sm">
              {categories.map((category) => (
                <Link
                  key={category.slug}
                  href={`/products?category=${category.slug}`}
                  className="hover:text-orange-400"
                >
                  {category.name}
                </Link>
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-stone-800 px-4 py-6 text-center text-sm text-stone-500">
          <p>© {new Date().getFullYear()} BuildMart. All rights reserved.</p>

          <p className="mt-2 flex items-center justify-center gap-1.5 text-stone-400">
  Designed and Developed with
  <Heart size={14} className="fill-red-500 text-red-500" />
  by
  <span className="font-semibold text-orange-500">
    Manoj Kumar P V
  </span>
</p>
        </div>
      </footer>
    </main>
  );
}
