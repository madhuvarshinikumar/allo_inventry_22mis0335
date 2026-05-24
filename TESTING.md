# Testing Guide - Concurrency & Reservations

This guide explains how to verify the race-condition-free reservation system works correctly.

## Prerequisites

- Development server running (`npm run dev`)
- Database seeded (`npm run prisma:seed`)
- Postman or curl for API testing

## Test 1: Manual UI Race Condition Test

### Steps

1. **Open two browser windows** side by side
2. Navigate both to the **product listing page** (`http://localhost:3000`)
3. Find a product with **low stock** (e.g., OnePlus 13 with 100 units - we can work with this)
4. In both windows, navigate to the **checkout page** for the same product
5. **Simultaneously** (as fast as possible) click the "Reserve" button on both windows
6. Observe the results:
   - **One window**: Shows reservation success with countdown timer
   - **Other window**: Shows error "Not enough stock available" (409)

### Expected Behavior

Only one request should succeed. If both succeed, there's a bug in the concurrency logic.

### Why It Works

The `POST /api/reservations` endpoint uses:
```sql
SELECT ... FROM "Inventory" WHERE id = ? FOR UPDATE
```

This statement acquires an exclusive lock on the inventory row, ensuring only one transaction can read and modify it at a time.

---

## Test 2: Concurrent API Requests (Apache Bench)

### Setup

Install Apache Bench (comes with Apache):
```bash
# macOS
brew install httpd

# Linux
sudo apt-get install apache2-utils

# Windows - download from apache.org
```

### Create Test Data File

Save as `reserve_request.json`:
```json
{
  "inventoryId": "INVENTORY_ID_HERE",
  "quantity": 1
}
```

Replace `INVENTORY_ID_HERE` with an actual inventory ID from your database. Get it by:
```bash
curl http://localhost:3000/api/products | grep -i inventoryId
```

### Run Concurrent Test

```bash
# Send 10 concurrent requests for a single reserved unit
ab -n 10 -c 10 -p reserve_request.json \
  -T application/json \
  http://localhost:3000/api/reservations
```

### Expected Results

- **Exactly 1 request succeeds** (HTTP 201)
- **Exactly 9 requests fail** (HTTP 409)

If you see more than one 201, the concurrency lock is broken.

### Example Output

```
This is ApacheBench, Version 2.3 <revision>
...
Finished 10 requests

Percentage of the requests served within a certain time:
  50%    45 (ms)
  100%   156 (ms)
```

Check stderr/stdout for status codes.

---

## Test 3: Idempotency Test

### Using curl

```bash
# Create a reservation with an idempotency key
curl -X POST http://localhost:3000/api/reservations \
  -H "Content-Type: application/json" \
  -d '{
    "inventoryId": "YOUR_INVENTORY_ID",
    "quantity": 1,
    "idempotencyKey": "test-idempotency-123"
  }'
```

Save the response. It should return status `201` and a reservation object.

### Retry with Same Key

Run the exact same curl command again. You should get:
- **Status 200** (not 201, because it's a retry)
- **Same reservation ID** as before
- **No duplicate** in the database

Verify there's only one reservation with that ID:
```sql
SELECT COUNT(*) FROM "Reservation" WHERE "idempotencyKey" = 'test-idempotency-123';
-- Result: 1 (not 2)
```

---

## Test 4: Reservation Expiry

### Manual Test (10 minute wait)

1. Create a reservation: `POST /api/reservations` 
2. Note the `expiresAt` timestamp
3. Wait 10 minutes
4. Try to confirm: `POST /api/reservations/:id/confirm`
5. Expected response: **HTTP 410** with message "Reservation has expired"

### Faster Test (Modify Expiry Time)

Temporarily change the expiry window in `src/app/api/reservations/route.ts`:

```typescript
// Change this line (currently 10 * 60 * 1000 = 10 minutes):
const expiresAt = new Date(Date.now() + 10 * 1000);  // 10 seconds for testing
```

Then:
1. Create a reservation
2. Wait 11 seconds
3. Try to confirm
4. Should get HTTP 410

**Remember to revert this change!**

---

## Test 5: Cleanup Cron Endpoint

### Manual Trigger

```bash
curl -X POST http://localhost:3000/api/cron/cleanup-expired-reservations
```

Response should be:
```json
{
  "success": true,
  "releasedCount": 5,
  "message": "Released 5 expired reservations"
}
```

### Verify Cleanup

1. Create a reservation and wait for it to expire
2. Before cleanup, check inventory:
   ```sql
   SELECT "reservedUnits" FROM "Inventory" WHERE id = 'YOUR_INVENTORY_ID';
   -- Should show: 1 (or however many units you reserved)
   ```
3. Call the cleanup endpoint
4. Check inventory again:
   ```sql
   SELECT "reservedUnits" FROM "Inventory" WHERE id = 'YOUR_INVENTORY_ID';
   -- Should show: 0 (units released)
   ```

---

## Test 6: Confirm Reserve to Release Flow

### Complete Flow Test

1. **Reserve**: `POST /api/reservations`
   - Body: `{ "inventoryId": "...", "quantity": 2 }`
   - Expected: 201, get `reservationId`

2. **Check Status**: `GET /api/reservations/:id` (if implemented)
   - Should show `status: "PENDING"`

3. **Confirm**: `POST /api/reservations/:id/confirm`
   - Expected: 200, status changes to `CONFIRMED`

4. **Check Inventory**: Verify reserved units decreased
   ```sql
   SELECT * FROM "Inventory" WHERE id = '...'
   ```

### Release Flow Test

1. **Reserve**: `POST /api/reservations` → Get `reservationId`
2. **Release**: `POST /api/reservations/:id/release`
   - Expected: 200, status changes to `RELEASED`
3. **Check Inventory**: Reserved units should return
   ```sql
   SELECT "reservedUnits" FROM "Inventory" WHERE id = '...';
   -- Should be back to previous value
   ```

---

## Test 7: Error Cases

### Test 409 (Insufficient Stock)

1. Find an inventory with only 2 units total, 2 reserved (0 available)
2. Try to reserve 1 unit: `POST /api/reservations`
   - Expected: **409**
   - Response: `{ "error": "Not enough stock available" }`

### Test 410 (Expired Reservation)

1. Create a reservation and wait for expiry
2. Try to confirm: `POST /api/reservations/:id/confirm`
   - Expected: **410**
   - Response: `{ "error": "Reservation has expired" }`

### Test 404 (Not Found)

```bash
curl -X POST http://localhost:3000/api/reservations/nonexistent-id/confirm
```
- Expected: **404**
- Response: `{ "error": "Reservation not found" }`

---

## Test 8: Frontend State Management

### Test without Page Refresh

1. Go to checkout page
2. Create a reservation
3. **Without refreshing**, confirm the reservation
4. Verify countdown timer updates
5. Verify status message changes to "Purchase Confirmed!"
6. Page should auto-redirect after 2 seconds

### Test with Page Refresh

1. Create a reservation
2. Refresh the page (Ctrl+R or Cmd+R)
3. Reservation state should be lost (frontend) but persisted in DB
4. Go back to `/checkout?products=...`
5. You can create a new reservation

---

## Performance Characteristics to Verify

After running tests, check these metrics:

### Response Time

```bash
time curl -X POST http://localhost:3000/api/reservations \
  -H "Content-Type: application/json" \
  -d '{"inventoryId": "...", "quantity": 1}'
```

- Typical: 20-50ms
- If >100ms: May have slow database

### Database Lock Time

The lock is held for the duration of the transaction (~10-20ms). If you see a pattern of many 409s with a few intermittent successes in heavy load, the lock timing is working.

---

## Debugging Tips

### See All Pending Reservations

```sql
SELECT "id", "inventoryId", "quantity", "status", "expiresAt" 
FROM "Reservation" 
WHERE "status" = 'PENDING'
ORDER BY "createdAt" DESC;
```

### Check Inventory State

```sql
SELECT 
  p.name,
  i."id",
  i."totalUnits",
  i."reservedUnits",
  (i."totalUnits" - i."reservedUnits") as available
FROM "Inventory" i
JOIN "Product" p ON i."productId" = p."id"
ORDER BY p.name;
```

### Monitor Transaction Locks

```sql
-- PostgreSQL: See active locks
SELECT * FROM pg_stat_activity WHERE state = 'active';
```

---

## Continuous Integration

To automate these tests in CI/CD:

```bash
# Run all tests
pytest tests/concurrency/test_race_condition.py -v
```

(Would require pytest setup with test fixtures)

---

## Summary Checklist

- [ ] Manual UI race condition test passes
- [ ] Apache Bench test shows exactly 1/10 success
- [ ] Idempotency prevents duplicates
- [ ] Expiry correctly returns 410
- [ ] Cleanup endpoint releases reserved units
- [ ] Full reserve → confirm → redirect flow works
- [ ] All error cases (409, 410, 404) handled correctly
- [ ] Frontend updates without page refresh
- [ ] Performance is acceptable (<100ms per request)

If all tests pass, the race-condition-free reservation system is working correctly! 🎉
