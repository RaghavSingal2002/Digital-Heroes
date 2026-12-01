# Digital Heroes

### Create. Customize. Order. Track.

A full-stack product customization and e-commerce platform where
customers can personalize products, save designs, manage their cart, pay
online, and track orders.

[![Next.js](https://img.shields.io/badge/Next.js-15.5-black?logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)](https://react.dev/)
[![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs)](https://nestjs.com/)
[![Prisma](https://img.shields.io/badge/Prisma-6.19-2D3748?logo=prisma)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-4169E1?logo=postgresql)](https://supabase.com/)

**Live application:** https://digital-heroes-tau-eight.vercel.app\
**Backend API:** https://digital-heroes-zy91.onrender.com

------------------------------------------------------------------------

## Table of Contents

-   [Overview](#overview)
-   [Features](#features)
-   [Technology Stack](#technology-stack)
-   [Architecture](#architecture)
-   [Project Structure](#project-structure)
-   [Getting Started](#getting-started)
-   [Environment Variables](#environment-variables)
-   [Database](#database)
-   [Running the Project](#running-the-project)
-   [API Overview](#api-overview)
-   [Payment Workflow](#payment-workflow)
-   [Testing](#testing)
-   [Deployment](#deployment)
-   [Security and Reliability](#security-and-reliability)
-   [Troubleshooting](#troubleshooting)
-   [Future Improvements](#future-improvements)
-   [License](#license)

## Overview

**Digital Heroes** is a full-stack e-commerce application focused on
personalized products. Customers can explore a product catalogue,
customize products, save designs, add products to a shopping cart,
complete checkout, and track their orders.

The platform also provides administrative tools for monitoring business
metrics, managing products and customers, and updating order fulfilment
statuses.

The project uses a pnpm monorepo containing a Next.js frontend and a
NestJS REST API. PostgreSQL stores application data, Prisma provides
database access, Supabase Auth handles authentication, and Razorpay
powers online payments.

## Features

### Customer experience

-   Browse products and view product details.
-   Customize products using the product designer.
-   Save and manage personal designs.
-   Add products and designs to the shopping cart.
-   Update quantities and remove cart items.
-   Submit shipping details during checkout.
-   Pay using Razorpay Checkout.
-   View order history and order details.
-   Track order fulfilment status.

### Admin experience

-   Protected admin dashboard and management routes.
-   Dashboard metrics for orders, revenue, and customers.
-   Search, filter, and paginate orders.
-   View order details and update fulfilment status.
-   Search and manage customer accounts.
-   Activate or deactivate customer accounts.
-   Restrict order confirmation and fulfilment to successfully paid
    orders.
-   Enforce valid order-status transitions.

### Payment and reliability

-   Server-side Razorpay order creation.
-   Server-side payment signature verification.
-   Webhook signature verification using the raw request body.
-   Handling of `payment.captured` and `payment.failed` events.
-   Idempotent webhook event processing to help prevent duplicate
    processing.
-   Validation of payment amount, currency, gateway order, and payment
    status.
-   Cart cleanup after successful payment while preserving cart changes
    made after order creation.

## Technology Stack

  Layer              Technology              Purpose
  ------------------ ----------------------- ------------------------------------------
  Frontend           Next.js 15.5            Web application and routing
  UI                 React 19                Component-based interface
  Language           TypeScript              Type safety across the application
  Backend            NestJS 10               REST API and application services
  Database           PostgreSQL (Supabase)   Persistent application data
  ORM                Prisma 6.19             Schema, migrations, and database queries
  Authentication     Supabase Auth           User authentication
  Payments           Razorpay                Online payment checkout
  Package manager    pnpm 10                 Monorepo dependency management
  Frontend hosting   Vercel                  Frontend deployment
  Backend hosting    Render                  API deployment

## Architecture

``` text
                  Customer / Administrator
                            |
                            v
                 Next.js + React Frontend
                       (Vercel)
                            |
                      HTTPS REST API
                            |
                            v
                     NestJS Backend
                       (Render)
                            |
          +-----------------+-----------------+
          |                 |                 |
          v                 v                 v
     Supabase Auth       Prisma ORM        Razorpay
     Authentication     Data access       Payments
                            |
                            v
                   Supabase PostgreSQL
```

The frontend communicates with the backend using the configured API base
URL. The backend validates requests, enforces authentication and
authorization, applies business rules, and accesses PostgreSQL through
Prisma.

Razorpay sends payment events to the backend webhook endpoint. The
webhook handler verifies the signature before processing an event.

## Project Structure

``` text
digital-heroes-phase1-foundation/
│
├── apps/
│   ├── web/                         # Next.js frontend
│   │   ├── src/
│   │   │   └── app/                 # App Router pages and routes
│   │   ├── public/                  # Static assets
│   │   ├── .env.local               # Local frontend environment
│   │   └── package.json
│   │
│   └── api/                         # NestJS backend
│       ├── src/
│       │   ├── auth/                # Authentication and guards
│       │   ├── admin/               # Admin dashboard and management
│       │   ├── cart/                # Shopping cart
│       │   ├── designs/             # Saved product designs
│       │   ├── orders/              # Orders and payment verification
│       │   ├── payments/            # Razorpay and webhook handling
│       │   ├── products/            # Product catalogue
│       │   ├── app.module.ts
│       │   └── main.ts
│       └── package.json
│
├── database/
│   └── prisma/
│       ├── schema.prisma            # Database schema
│       └── migrations/              # Database migrations
│
├── backups/                         # Local backups (Git-ignored)
├── package.json                     # Root workspace scripts
├── pnpm-workspace.yaml              # pnpm workspace configuration
├── pnpm-lock.yaml                   # Root dependency lockfile
└── README.md
```

This is a high-level view of the main application areas. Individual
files and additional folders may differ as the project evolves.

## Getting Started

### Prerequisites

Install:

-   Node.js 22.x
-   pnpm 10.x
-   Git
-   A Supabase project with PostgreSQL and Supabase Auth configured
-   A Razorpay account for payment testing

Verify your installation:

``` powershell
node --version
pnpm --version
git --version
```

### 1. Clone the repository

``` powershell
git clone https://github.com/RaghavSingal2002/Digital-Heroes.git
cd Digital-Heroes
```

### 2. Install dependencies

``` powershell
pnpm install
```

### 3. Configure environment variables

Create a root `.env` file and an `apps/web/.env.local` file. Use the
variable names listed below and supply values from your own Supabase and
Razorpay dashboards.

Never commit these files.

### 4. Generate the Prisma client

``` powershell
pnpm db:generate
```

### 5. Apply database migrations

``` powershell
pnpm db:migrate
```

For local development, use the development migration script defined in
the root `package.json`. Review migrations before applying them to a
production database.

### 6. Start the applications

Run the backend and frontend in separate PowerShell terminals.

**Terminal 1 --- Backend**

``` powershell
pnpm --filter @digital-heroes/api start:dev
```

**Terminal 2 --- Frontend**

``` powershell
pnpm --filter @digital-heroes/web dev
```

Open the frontend URL printed by Next.js, normally
`http://localhost:3000`. The backend normally listens on port `3001`,
with API routes under `/api`.

If a script name differs in your checkout, inspect the `scripts` section
of the root and application `package.json` files.

## Environment Variables

The following table documents variable names, not actual credentials.
Never publish API keys, database URLs, access tokens, or webhook
secrets.

### Backend --- root `.env`

  -----------------------------------------------------------------------
  Variable                            Description
  ----------------------------------- -----------------------------------
  `DATABASE_URL`                      PostgreSQL connection string used
                                      by the application

  `DIRECT_URL`                        Direct PostgreSQL connection string
                                      for migrations or direct database
                                      operations

  `SUPABASE_URL`                      Supabase project URL

  `SUPABASE_ANON_KEY`                 Supabase anonymous/public key used
                                      by the authentication integration

  `RAZORPAY_KEY_ID`                   Razorpay key ID

  `RAZORPAY_KEY_SECRET`               Razorpay API secret

  `RAZORPAY_WEBHOOK_SECRET`           Secret used to verify Razorpay
                                      webhook signatures

  `FRONTEND_URL`                      Allowed frontend origin(s) for
                                      CORS; multiple origins may be
                                      comma-separated

  `PORT`                              Backend listening port; hosting
                                      platforms may supply this
                                      automatically

  `NODE_ENV`                          Runtime environment, such as
                                      `development` or `production`
  -----------------------------------------------------------------------

### Frontend --- `apps/web/.env.local`

  -----------------------------------------------------------------------
  Variable                            Description
  ----------------------------------- -----------------------------------
  `NEXT_PUBLIC_API_URL`               Backend API base URL, including
                                      `/api`

  `NEXT_PUBLIC_SUPABASE_URL`          Supabase project URL used by the
                                      frontend

  `NEXT_PUBLIC_SUPABASE_ANON_KEY`     Supabase anonymous/public key used
                                      by the frontend
  -----------------------------------------------------------------------

Typical local API configuration:

``` env
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

In the deployed frontend, configure this variable to point to the
deployed backend API.

Only variables intentionally prefixed with `NEXT_PUBLIC_` should be
exposed to browser code. Never put a private API secret, database
password, or service-role key in a `NEXT_PUBLIC_` variable.

## Database

The application uses PostgreSQL hosted by Supabase. Prisma manages the
application schema and database access.

Useful commands:

``` powershell
pnpm db:generate
pnpm db:migrate
```

Main schema file:

``` text
database/prisma/schema.prisma
```

Migration history:

``` text
database/prisma/migrations/
```

### Backup recommendations

-   Create regular PostgreSQL backups.
-   Store an encrypted copy separately from the application and
    database.
-   Keep backups out of Git.
-   Periodically restore a backup into a separate test database.
-   Verify important application tables and records after restoration.
-   Do not assume restoring application tables also restores
    Supabase-managed services such as Auth or Storage.

## Running the Project

### Development

``` powershell
pnpm --filter @digital-heroes/api start:dev
pnpm --filter @digital-heroes/web dev
```

Run these commands in separate terminals.

### Production builds

Backend:

``` powershell
pnpm --filter @digital-heroes/api build
```

Frontend:

``` powershell
pnpm --filter ./apps/web build
```

### Production backend

``` powershell
pnpm --filter @digital-heroes/api start:prod
```

The frontend production deployment is served by Vercel.

## API Overview

The backend API uses the `/api` global prefix. This is a high-level
route overview; check the corresponding controllers and DTOs for exact
request bodies and response formats.

  ---------------------------------------------------------------------------------------
  Area                    Route                                   Purpose
  ----------------------- --------------------------------------- -----------------------
  Products                `GET /api/products`                     List products

  Products                `GET /api/products/:id`                 Get a product

  Products                `POST /api/products`                    Create a product
                                                                  (admin)

  Products                `PATCH /api/products/:id`               Update a product
                                                                  (admin)

  Products                `DELETE /api/products/:id`              Delete a product
                                                                  (admin)

  Cart                    `GET /api/cart`                         Get the current user's
                                                                  cart

  Cart                    `POST /api/cart/items`                  Add an item

  Cart                    `PATCH /api/cart/items/:id`             Update item quantity

  Cart                    `DELETE /api/cart/items/:id`            Remove an item

  Cart                    `DELETE /api/cart`                      Clear the cart

  Orders                  `POST /api/orders`                      Create an order and
                                                                  payment order

  Orders                  `POST /api/orders/verify-payment`       Verify a checkout
                                                                  payment

  Orders                  `GET /api/orders`                       Get the current user's
                                                                  orders

  Orders                  `GET /api/orders/:id`                   Get an order belonging
                                                                  to the current user

  Admin                   `GET /api/admin/dashboard`              Dashboard metrics

  Admin                   `GET /api/admin/orders`                 Search and list orders

  Admin                   `GET /api/admin/customers`              List and search
                                                                  customers

  Webhook                 `POST /api/payments/razorpay/webhook`   Receive Razorpay
                                                                  payment events
  ---------------------------------------------------------------------------------------

Authenticated routes require a valid Supabase access token.
Administrative routes additionally require an admin role. The Razorpay
webhook is authenticated through its signature rather than a customer
access token.

## Payment Workflow

The checkout process uses server-side payment verification:

1.  The customer submits checkout details.
2.  The backend validates the cart and calculates the order total using
    database product prices.
3.  The backend creates a Razorpay payment order.
4.  The frontend opens Razorpay Checkout.
5.  After checkout, the frontend sends payment details to the backend
    for verification.
6.  The backend verifies the payment signature and checks payment
    details with Razorpay.
7.  The order is marked paid and confirmed only after successful
    verification.
8.  Cart cleanup removes only the original purchased cart items,
    preserving subsequent cart changes.

### Webhook handling

Razorpay sends payment events to:

``` text
POST /api/payments/razorpay/webhook
```

The backend verifies the webhook signature against the raw request body
before processing the event. Event IDs support duplicate-event handling.

The application handles `payment.captured` and `payment.failed` events.
A captured payment for a cancelled order requires a separate refund
decision; successful webhook receipt does not itself mean a refund has
been issued.

### Test mode and live mode

Use Razorpay Test Mode while developing and validating the application.
Before enabling Live Mode:

-   Verify successful and failed payment scenarios.
-   Verify webhook signatures and event handling.
-   Define and test cancellation and refund procedures.
-   Confirm production credentials are stored only in the backend
    environment.
-   Complete a final end-to-end production payment review.

## Testing

The backend includes unit tests for authentication, authorization,
products, cart, orders, Razorpay services, and webhook processing.

Run the backend test suite:

``` powershell
pnpm --filter @digital-heroes/api test -- --runInBand
```

Build the backend:

``` powershell
pnpm --filter @digital-heroes/api build
```

Build the frontend:

``` powershell
pnpm --filter ./apps/web build
```

Check Git whitespace errors:

``` powershell
git diff --check
```

### Current verification baseline

At the time this README was prepared, the reported backend test run
showed:

-   **11 test suites passed**
-   **132 tests passed**
-   Backend production build passed.
-   Frontend production build passed.
-   `git diff --check` passed.

These results describe the reported verification run, not a guarantee
that future code changes or deployments are tested.

## Deployment

### Frontend --- Vercel

Live frontend:

https://digital-heroes-tau-eight.vercel.app

Deployment configuration:

-   Root Directory: `apps/web`
-   Framework: Next.js
-   Node.js: 22.x
-   Production branch: `main`
-   Configure frontend environment variables in Vercel.
-   Set `NEXT_PUBLIC_API_URL` to the deployed backend API base URL.

### Backend --- Render

Live backend:

https://digital-heroes-zy91.onrender.com

API base URL:

``` text
https://digital-heroes-zy91.onrender.com/api
```

Build command:

``` bash
pnpm install --frozen-lockfile && pnpm db:generate && pnpm --filter @digital-heroes/api build
```

Start command:

``` bash
pnpm --filter @digital-heroes/api start:prod
```

Configure backend environment variables in Render. Do not put private
backend secrets in frontend deployment variables.

Hosting plans and platform behavior can change. Review current Vercel
and Render project settings before changing deployment configuration.

## Security and Reliability

The application includes these security and reliability measures:

-   Supabase access-token validation on protected API routes.
-   Role-based authorization for admin routes.
-   DTO validation and rejection of unexpected request fields.
-   Server-side product price and order-total calculation.
-   Ownership checks for customer carts, designs, and orders.
-   Payment signature verification.
-   Razorpay webhook signature verification using the raw request body.
-   Idempotent handling of repeated webhook events.
-   Validation of payment amount, currency, and gateway order
    association.
-   Restrictions on invalid order-status transitions.
-   Safe public user responses that do not expose password credentials.

### Production checklist

Before enabling live payments and opening the platform to customers,
verify:

-   [ ] Production secrets are private, current, and correctly
    configured.
-   [ ] Any previously exposed credentials have been rotated.
-   [ ] Customer and admin authorization have been tested.
-   [ ] Payment success and failure paths have been tested.
-   [ ] Refund and cancellation procedures are documented and tested.
-   [ ] Razorpay production webhook is configured and verified.
-   [ ] Automated encrypted off-site backups are configured.
-   [ ] A database restore has been tested.
-   [ ] Production logs and error monitoring are reviewed.
-   [ ] Frontend and backend production URLs and CORS settings are
    correct.
-   [ ] The final release has passed backend tests and frontend/backend
    builds.

## Troubleshooting

### Frontend cannot connect to the API

-   Confirm `NEXT_PUBLIC_API_URL` points to the correct backend URL.
-   Ensure the URL includes `/api`.
-   Confirm the backend is running and reachable.
-   Check Render logs for API errors.
-   Verify `FRONTEND_URL` and CORS configuration on the backend.

### Prisma client or schema errors

Run:

``` powershell
pnpm db:generate
```

Review the Prisma schema and migration history before applying database
changes.

### Razorpay payment verification fails

-   Confirm the key ID and key secret belong to the same Razorpay mode.
-   Confirm the frontend and backend use the expected payment order.
-   Review the backend verification response and Render logs.
-   Confirm the webhook secret matches the configured Razorpay webhook
    secret.
-   Never share payment secrets or full environment files when
    requesting help.

### Dynamic rendering messages during frontend build

A dynamic route may be rendered on demand rather than statically
generated. Review the route's data-fetching configuration and confirm
production API requests use the deployed API URL rather than a local
development URL.

### Multiple pnpm lockfile warning

The workspace currently reports more than one lockfile. Review the pnpm
workspace and deployment configuration before deleting any lockfile.
Keep the lockfile used by the configured deployment workflow.

## Future Improvements

Potential improvements after the current release is stable:

-   Automated off-site backup scheduling and recovery drills.
-   Centralized error tracking and application monitoring.
-   More comprehensive end-to-end browser tests.
-   Rate limiting and abuse protection for public API routes.
-   Improved product image optimization and media management.
-   Email notifications for order and payment updates.
-   Automated refund workflows with appropriate safeguards.
-   CI checks for tests, builds, and dependency security.
-   Accessibility and performance audits.

## Contributing

Contributions and suggestions are welcome.

1.  Fork the repository.
2.  Create a feature branch.
3.  Make a focused change.
4.  Run the relevant tests and production builds.
5.  Open a pull request describing the change.

During release readiness, prioritize bug fixes, security improvements,
and reliability work over adding new features.

## License

No license has been specified in the project information available for
this README. Add a `LICENSE` file and update this section before
permitting reuse or redistribution.

------------------------------------------------------------------------

::: {align="center"}
**Digital Heroes --- Personalize your products. Simplify your
shopping.**

Built with Next.js, NestJS, PostgreSQL, Supabase, Prisma, and Razorpay.
:::
