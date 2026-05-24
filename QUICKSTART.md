# Quick Start Guide

Get the Allo Inventory & Reservation system running in 5 minutes.

## Prerequisites

- Node.js 18+ installed
- PostgreSQL database (local or cloud - Supabase, Neon, Railway)

## Step 1: Configure Database (1 min)

### Option A: Local PostgreSQL

```bash
# Create a new database
createdb allo_inventory

# Create .env.local
cat > .env.local << EOF
DATABASE_URL="postgresql://postgres:password@localhost:5432/allo_inventory"
EOF
```

### Option B: Supabase (Free Tier)

1. Go to [supabase.com](https://supabase.com) and create a project
2. Copy the connection string from `Settings → Database → Connection Pooling`
3. Create `.env.local`:
   ```
   DATABASE_URL="postgresql://postgres:[password]@db.[project-id].supabase.co:5432/postgres"
   ```

### Option C: Neon (Free Tier)

1. Go to [neon.tech](https://neon.tech) and create a project
2. Copy the connection string
3. Create `.env.local`:
   ```
   DATABASE_URL="postgresql://user:password@ep-XXX.neon.tech/dbname"
   ```

## Step 2: Setup Project (1 min)

```bash
# Install dependencies
npm install

# Run migrations (creates tables)
npx prisma migrate dev

# Seed database (adds test data)
npm run prisma:seed
```

## Step 3: Start Development Server (1 min)

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) 🚀

## What You Can Do Now

- ✅ **View Products**: See all products with stock levels per warehouse
- ✅ **Make Reservations**: Click "Reserve" and select warehouse + quantity
- ✅ **Live Countdown**: Watch 10-minute timer tick down
- ✅ **Confirm or Cancel**: Complete purchase or release reservation

## Test Concurrency (Advanced)

Open two browser windows side by side and try to reserve the same product simultaneously:

```bash
# Terminal 1: Development server running
npm run dev

# Terminal 2: Open http://localhost:3000 in two browser windows
# Try to reserve the last 1 unit from both windows at the same time
# Result: One succeeds (201), one fails (409)
```

## Key Files

| File | Purpose |
|------|---------|
| `src/app/page.tsx` | Product listing page |
| `src/app/checkout/page.tsx` | Checkout with countdown |
| `src/app/api/reservations/route.ts` | **Core concurrency logic** |
| `prisma/schema.prisma` | Data model |
| `README.md` | Full documentation |
| `TESTING.md` | Detailed testing guide |

## Troubleshooting

### "Cannot find module '@prisma/client'"

```bash
npm install @prisma/client prisma
npx prisma generate
```

### "Connection refused" (Database error)

Check your `DATABASE_URL` in `.env.local`:
```bash
# Test connection
psql $DATABASE_URL -c "SELECT 1"
```

### "No migrations found"

```bash
# Create initial migration
npx prisma migrate dev --name init
```

### Seed fails

Ensure migrations are run first:
```bash
npx prisma migrate deploy
npm run prisma:seed
```

## Next Steps

1. **Read the README** for full documentation
2. **Check TESTING.md** for how to verify concurrency works
3. **Review the code** in `src/app/api/reservations/route.ts` to understand the race-condition fix

## Deploy to Production

See "Deployment" section in [README.md](README.md) for Vercel + Supabase setup.

---

**That's it!** You now have a working reservation system with race-condition protection. 🎉
