'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Inventory {
  id: string;
  productId: string;
  warehouseId: string;
  totalUnits: number;
  reservedUnits: number;
  availableUnits: number;
  warehouse: {
    id: string;
    name: string;
  };
}

interface Product {
  id: string;
  name: string;
  inventories: Inventory[];
}

interface Reservation {
  id: string;
  inventoryId: string;
  quantity: number;
  status: string;
  expiresAt: string;
  createdAt: string;
}

export default function CheckoutPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const productId = searchParams.get('products');

  const [product, setProduct] = useState<Product | null>(null);
  const [selectedInventoryId, setSelectedInventoryId] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [timeRemaining, setTimeRemaining] = useState<number>(0);
  const [confirming, setConfirming] = useState(false);
  const [releasing, setReleasing] = useState(false);

  useEffect(() => {
    const fetchProduct = async () => {
      if (!productId) {
        setError('No product selected');
        setLoading(false);
        return;
      }

      try {
        const response = await fetch('/api/products');
        if (!response.ok) throw new Error('Failed to fetch products');
        const products = await response.json();
        const found = products.find((p: Product) => p.id === productId);
        if (found) {
          setProduct(found);
          if (found.inventories.length > 0) {
            setSelectedInventoryId(found.inventories[0].id);
          }
        } else {
          setError('Product not found');
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
  }, [productId]);

  // Countdown timer for reservation expiry
  useEffect(() => {
    if (!reservation) return;

    const tick = () => {
      const remaining = new Date(reservation.expiresAt).getTime() - Date.now();
      if (remaining <= 0) {
        setTimeRemaining(0);
        setReservation(null);
        setError('Reservation expired');
      } else {
        setTimeRemaining(remaining);
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [reservation]);

  const handleReserve = async () => {
    if (!selectedInventoryId) {
      setError('Please select a warehouse');
      return;
    }

    setError(null);
    try {
      const response = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inventoryId: selectedInventoryId,
          quantity,
        }),
      });

      if (response.status === 409) {
        setError('Not enough stock available for the requested quantity');
        return;
      }

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Reservation failed');
      }

      const data = await response.json();
      setReservation(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  };

  const handleConfirm = async () => {
    if (!reservation) return;

    setConfirming(true);
    setError(null);

    try {
      const response = await fetch(`/api/reservations/${reservation.id}/confirm`, {
        method: 'POST',
      });

      if (response.status === 410) {
        setError('Reservation has expired');
        setReservation(null);
        setConfirming(false);
        return;
      }

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Confirmation failed');
      }

      const data = await response.json();
      setReservation(data);
      setError(null);
      setTimeout(() => router.push('/'), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setConfirming(false);
    }
  };

  const handleCancel = async () => {
    if (!reservation) return;

    setReleasing(true);
    setError(null);

    try {
      const response = await fetch(`/api/reservations/${reservation.id}/release`, {
        method: 'POST',
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Cancellation failed');
      }

      setReservation(null);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setReleasing(false);
    }
  };

  const minutes = Math.floor(timeRemaining / 60000);
  const seconds = Math.floor((timeRemaining % 60000) / 1000);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-lg">Loading...</div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex items-center justify-center min-h-screen flex-col gap-4">
        <div className="text-lg text-red-600">Product not found</div>
        <Link href="/" className="text-blue-600 hover:underline">
          Back to products
        </Link>
      </div>
    );
  }

  const selectedInventory = product.inventories.find(
    (inv) => inv.id === selectedInventoryId
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-12">
        <Link href="/" className="text-blue-600 hover:underline mb-6 inline-block">
          ← Back to products
        </Link>

        <div className="bg-white rounded-lg shadow-md p-8">
          <h1 className="text-3xl font-bold mb-6">{product.name}</h1>

          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-md text-red-700">
              {error}
            </div>
          )}

          {!reservation ? (
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Select Warehouse
                </label>
                <select
                  value={selectedInventoryId}
                  onChange={(e) => setSelectedInventoryId(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {product.inventories.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.warehouse.name} ({inv.availableUnits} available)
                    </option>
                  ))}
                </select>
              </div>

              {selectedInventory && (
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-md">
                  <p className="text-sm">
                    <span className="font-semibold">{selectedInventory.availableUnits}</span>
                    {' '}units available (
                    <span className="font-semibold">{selectedInventory.totalUnits}</span>
                    {' '}total)
                  </p>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium mb-2">
                  Quantity to Reserve
                </label>
                <input
                  type="number"
                  min="1"
                  max={selectedInventory?.availableUnits || 1}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full px-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <button
                onClick={handleReserve}
                className="w-full bg-green-600 text-white py-3 rounded-md hover:bg-green-700 transition-colors font-semibold"
              >
                Reserve Now
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="p-4 bg-green-50 border border-green-200 rounded-md">
                <p className="text-green-700 font-semibold mb-2">✓ Reservation Confirmed</p>
                <p className="text-sm text-gray-600">
                  Reservation ID: <span className="font-mono">{reservation.id}</span>
                </p>
                <p className="text-sm text-gray-600">
                  Quantity: <span className="font-semibold">{reservation.quantity}</span> units
                </p>
              </div>

              <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-md">
                <p className="text-yellow-700 font-semibold mb-2">⏱ Time Remaining</p>
                <p className="text-3xl font-bold text-yellow-700">
                  {minutes}:{seconds.toString().padStart(2, '0')}
                </p>
                <p className="text-sm text-gray-600 mt-1">
                  Complete your purchase before expiry
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={handleConfirm}
                  disabled={confirming || reservation.status === 'CONFIRMED'}
                  className="bg-blue-600 text-white py-3 rounded-md hover:bg-blue-700 transition-colors font-semibold disabled:bg-gray-400"
                >
                  {confirming ? 'Confirming...' : 'Confirm Purchase'}
                </button>
                <button
                  onClick={handleCancel}
                  disabled={releasing}
                  className="bg-red-600 text-white py-3 rounded-md hover:bg-red-700 transition-colors font-semibold disabled:bg-gray-400"
                >
                  {releasing ? 'Cancelling...' : 'Cancel'}
                </button>
              </div>

              {reservation.status === 'CONFIRMED' && (
                <div className="p-4 bg-green-50 border border-green-200 rounded-md text-center">
                  <p className="text-green-700 font-semibold">✓ Purchase Confirmed!</p>
                  <p className="text-sm text-gray-600">Redirecting to home...</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
