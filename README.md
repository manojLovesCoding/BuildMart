<div align="center">
  <h1>BuildMart</h1>
  <p><strong>A full-stack hardware store e-commerce and management platform.</strong></p>
  <p>
    <a href="https://buildmart-store.vercel.app">Live Website</a> ·
    <a href="https://buildmart-backend-i2zv.onrender.com/api/health">API Health</a>
  </p>
</div>

<hr>

<h2>About BuildMart</h2>

<p>
  BuildMart is a full-stack e-commerce and store-management application for hardware
  products such as glass, plywood, laminates, tools, and other building materials.
  Customers can browse products, manage their carts, place orders, and track purchases.
  Store administrators and staff can manage products, inventory, suppliers, purchases,
  customers, and orders through role-based dashboards.
</p>

<h2>Live Deployment</h2>

<table>
  <thead>
    <tr>
      <th>Service</th>
      <th>Platform</th>
      <th>URL</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Frontend</td>
      <td>Vercel</td>
      <td><a href="https://buildmart-store.vercel.app">buildmart-store.vercel.app</a></td>
    </tr>
    <tr>
      <td>Backend API</td>
      <td>Render</td>
      <td><a href="https://buildmart-backend-i2zv.onrender.com">buildmart-backend-i2zv.onrender.com</a></td>
    </tr>
    <tr>
      <td>API Health Check</td>
      <td>Render</td>
      <td><a href="https://buildmart-backend-i2zv.onrender.com/api/health">Check API status</a></td>
    </tr>
    <tr>
      <td>Database</td>
      <td>Neon</td>
      <td>PostgreSQL</td>
    </tr>
  </tbody>
</table>

<h2>Features</h2>

<h3>Customer Features</h3>
<ul>
  <li>Browse and search hardware products.</li>
  <li>Explore product categories and product details.</li>
  <li>Support for fixed-price and area-based product pricing.</li>
  <li>Add products to the shopping cart and update quantities.</li>
  <li>Checkout with home delivery or store pickup.</li>
  <li>Cash on Delivery (COD) and online payment options.</li>
  <li>View order history and order status.</li>
  <li>Manage customer profiles and delivery addresses.</li>
</ul>

<h3>Administration and Store Management</h3>
<ul>
  <li>Role-based access for administrators, managers, employees, and customers.</li>
  <li>Manage products and categories.</li>
  <li>Manage customers and staff accounts.</li>
  <li>Manage suppliers and purchase records.</li>
  <li>Monitor inventory and stock movements.</li>
  <li>View and manage customer orders.</li>
</ul>

<h3>Payments and Integrations</h3>
<ul>
  <li>Razorpay integration for online payments.</li>
  <li>Payment signature verification and webhook processing.</li>
  <li>Refund handling for eligible cancelled online orders.</li>
  <li>Cloudinary integration for product image storage.</li>
  <li>JWT authentication using HTTP-only cookies.</li>
</ul>

<h2>Technology Stack</h2>

<table>
  <thead>
    <tr>
      <th>Layer</th>
      <th>Technologies</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td>Frontend</td>
      <td>Next.js, React, TypeScript, Tailwind CSS, Framer Motion, React Toastify, Lucide React</td>
    </tr>
    <tr>
      <td>Backend</td>
      <td>Node.js, Express, TypeScript, Prisma ORM, Zod</td>
    </tr>
    <tr>
      <td>Database</td>
      <td>PostgreSQL (Neon)</td>
    </tr>
    <tr>
      <td>Authentication</td>
      <td>JWT, HTTP-only cookies</td>
    </tr>
    <tr>
      <td>Payments</td>
      <td>Razorpay</td>
    </tr>
    <tr>
      <td>Image Storage</td>
      <td>Cloudinary</td>
    </tr>
    <tr>
      <td>Hosting</td>
      <td>Vercel (frontend), Render (backend)</td>
    </tr>
  </tbody>
</table>

<h2>Project Structure</h2>

<pre>
BuildMart/
├── frontend/        # Next.js frontend application
├── backend/         # Express backend API
│   ├── prisma/      # Prisma schema and migrations
│   ├── src/         # Backend source code
│   └── ...
└── README.md
</pre>

<h2>Getting Started</h2>

<h3>Prerequisites</h3>
<ul>
  <li>Node.js and npm</li>
  <li>Git</li>
  <li>A PostgreSQL database</li>
  <li>Cloudinary credentials for image uploads</li>
  <li>Razorpay test credentials for online payment testing</li>
</ul>

<h3>1. Clone the Repository</h3>

<pre><code>git clone https://github.com/manojLovesCoding/BuildMart.git
cd BuildMart</code></pre>

<h3>2. Configure and Run the Backend</h3>

<pre><code>cd backend
npm install</code></pre>

<p>Create a <code>.env</code> file inside the <code>backend</code> directory:</p>

<pre><code>NODE_ENV=development
PORT=5000
DATABASE_URL="your_postgresql_connection_string"
JWT_SECRET="your_secret_at_least_32_characters_long"
CLIENT_URL="http://localhost:3000"

RAZORPAY_KEY_ID="your_razorpay_key_id"
RAZORPAY_KEY_SECRET="your_razorpay_key_secret"
RAZORPAY_WEBHOOK_SECRET="your_razorpay_webhook_secret"

CLOUDINARY_CLOUD_NAME="your_cloudinary_cloud_name"
CLOUDINARY_API_KEY="your_cloudinary_api_key"
CLOUDINARY_API_SECRET="your_cloudinary_api_secret"</code></pre>

<p>Generate Prisma Client:</p>

<pre><code>npx prisma generate --config prisma7.config.ts</code></pre>

<p>Apply the committed migrations to your development database:</p>

<pre><code>npx prisma migrate deploy --config prisma7.config.ts</code></pre>

<p>Start the backend development server:</p>

<pre><code>npm run dev</code></pre>

<p>The backend runs at <code>http://localhost:5000</code> by default.</p>

<p>Health-check endpoint:</p>

<pre><code>http://localhost:5000/api/health</code></pre>

<h3>3. Configure and Run the Frontend</h3>

<p>Open another terminal and run:</p>

<pre><code>cd frontend
npm install</code></pre>

<p>Create a <code>.env.local</code> file inside the <code>frontend</code> directory:</p>

<pre><code>NEXT_PUBLIC_API_URL=http://localhost:5000/api</code></pre>

<p>Start the frontend development server:</p>

<pre><code>npm run dev</code></pre>

<p>Open <code>http://localhost:3000</code> in your browser.</p>

<h2>Environment Variables</h2>

<h3>Backend Variables</h3>
<table>
  <thead>
    <tr>
      <th>Variable</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr><td><code>NODE_ENV</code></td><td>Application environment, such as development or production.</td></tr>
    <tr><td><code>PORT</code></td><td>Port used by the API server. The hosting platform may provide this automatically.</td></tr>
    <tr><td><code>DATABASE_URL</code></td><td>PostgreSQL connection URL.</td></tr>
    <tr><td><code>JWT_SECRET</code></td><td>Secret used to sign authentication tokens. Use a strong secret of at least 32 characters.</td></tr>
    <tr><td><code>CLIENT_URL</code></td><td>Allowed frontend origin for CORS.</td></tr>
    <tr><td><code>RAZORPAY_KEY_ID</code></td><td>Razorpay API key ID.</td></tr>
    <tr><td><code>RAZORPAY_KEY_SECRET</code></td><td>Razorpay API secret.</td></tr>
    <tr><td><code>RAZORPAY_WEBHOOK_SECRET</code></td><td>Secret used to verify Razorpay webhook signatures.</td></tr>
    <tr><td><code>CLOUDINARY_CLOUD_NAME</code></td><td>Cloudinary cloud name.</td></tr>
    <tr><td><code>CLOUDINARY_API_KEY</code></td><td>Cloudinary API key.</td></tr>
    <tr><td><code>CLOUDINARY_API_SECRET</code></td><td>Cloudinary API secret.</td></tr>
  </tbody>
</table>

<h3>Frontend Variables</h3>
<table>
  <thead>
    <tr>
      <th>Variable</th>
      <th>Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>NEXT_PUBLIC_API_URL</code></td>
      <td>Backend API base URL, including the <code>/api</code> path.</td>
    </tr>
  </tbody>
</table>

<p><strong>Security:</strong> Never commit <code>.env</code> or <code>.env.local</code> files. Do not expose database credentials, JWT secrets, Razorpay secrets, or Cloudinary secrets in frontend code or public repositories. Variables prefixed with <code>NEXT_PUBLIC_</code> are exposed to the browser and must contain public configuration only.</p>

<h2>Useful Commands</h2>

<h3>Backend</h3>
<p>Run these commands from the <code>backend</code> directory.</p>

<table>
  <thead>
    <tr><th>Command</th><th>Purpose</th></tr>
  </thead>
  <tbody>
    <tr><td><code>npm run dev</code></td><td>Start the development server.</td></tr>
    <tr><td><code>npm run build</code></td><td>Compile TypeScript.</td></tr>
    <tr><td><code>npm run typecheck</code></td><td>Run TypeScript checks without generating output.</td></tr>
    <tr><td><code>npm run lint</code></td><td>Run ESLint.</td></tr>
    <tr><td><code>npx prisma generate --config prisma7.config.ts</code></td><td>Generate Prisma Client.</td></tr>
    <tr><td><code>npx prisma migrate status --config prisma7.config.ts</code></td><td>Check database migration status.</td></tr>
  </tbody>
</table>

<h3>Frontend</h3>
<p>Run these commands from the <code>frontend</code> directory.</p>

<table>
  <thead>
    <tr><th>Command</th><th>Purpose</th></tr>
  </thead>
  <tbody>
    <tr><td><code>npm run dev</code></td><td>Start the Next.js development server.</td></tr>
    <tr><td><code>npm run build</code></td><td>Create a production build.</td></tr>
    <tr><td><code>npm run start</code></td><td>Start the production server locally.</td></tr>
    <tr><td><code>npm run lint</code></td><td>Run ESLint.</td></tr>
  </tbody>
</table>

<h2>Deployment Configuration</h2>

<h3>Vercel — Frontend</h3>
<p>Deploy the <code>frontend</code> directory as the project root. Configure this environment variable in Vercel:</p>

<pre><code>NEXT_PUBLIC_API_URL=https://buildmart-backend-i2zv.onrender.com/api</code></pre>

<h3>Render — Backend</h3>
<p>Deploy the <code>backend</code> directory as the service root. Configure the production environment variables securely in Render. Set the frontend origin for CORS:</p>

<pre><code>CLIENT_URL=https://buildmart-store.vercel.app</code></pre>

<p>Keep the database and service credentials in the hosting provider's environment settings. Do not add production secrets to this README or to Git.</p>

<h3>Neon — PostgreSQL</h3>
<p>The deployed backend connects to the managed PostgreSQL database hosted on Neon using the configured <code>DATABASE_URL</code>.</p>

<h3>Cloudinary — Images</h3>
<p>Cloudinary is used to store and serve product images. Configure its credentials in the backend environment.</p>

<h3>Razorpay — Payments</h3>
<p>Use Razorpay test credentials while validating checkout, payment verification, and webhook flows. Switch to live credentials only after completing end-to-end testing and configuring the production webhook.</p>

<h2>Security Guidelines</h2>
<ul>
  <li>Keep environment files and secrets out of source control.</li>
  <li>Use HTTPS for production services.</li>
  <li>Use strong, unique production secrets.</li>
  <li>Keep payment signature and webhook verification enabled.</li>
  <li>Restrict production CORS origins to trusted frontend domains.</li>
  <li>Never expose backend credentials through public frontend variables.</li>
</ul>

<h2>Contributing</h2>
<ol>
  <li>Create a feature branch.</li>
  <li>Make focused changes with clear commit messages.</li>
  <li>Run linting, type-checking, and build commands.</li>
  <li>Test the affected application workflows.</li>
  <li>Submit a pull request describing the changes.</li>
</ol>

<h2>License</h2>
<p>No open-source license has been specified for this repository. All rights are reserved unless a license is added by the project owner.</p>

<hr>

<div align="center">
  <p><strong>BuildMart</strong> — Hardware shopping and store management, in one place.</p>
  <p><a href="https://buildmart-store.vercel.app">Visit the live application</a></p>
</div>
