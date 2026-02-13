import React, { useMemo, useState } from 'react';
import menu from './menu.json';

const products = menu.products;
const deals = menu.deals;

const currency = (v) => `$${v.toFixed(2)}`;

function computeBaselineTotal(cart, productsList) {
  const productMap = new Map(productsList.map((p) => [p.id, p]));
  return cart.reduce((sum, item) => {
    const product = productMap.get(item.productId);
    if (!product) return sum;
    return sum + product.price * item.quantity;
  }, 0);
}

function optimizeCart(cart, productsList, dealsList) {
  const productIndex = new Map();
  productsList.forEach((p, idx) => productIndex.set(p.id, idx));

  const n = productsList.length;
  const quantities = new Array(n).fill(0);
  for (const item of cart) {
    const idx = productIndex.get(item.productId);
    if (idx === undefined) continue;
    quantities[idx] += item.quantity;
  }

  if (quantities.every((q) => q === 0)) return null;

  const singlePrices = productsList.map((p) => p.price);

  const dealReqs = dealsList.map((deal) => {
    const req = new Array(n).fill(0);
    for (const it of deal.items) {
      const idx = productIndex.get(it.productId);
      if (idx !== undefined) {
        req[idx] = it.quantity;
      }
    }
    return req;
  });

  const memo = new Map();

  function dfs(qtys) {
    const key = qtys.join(',');
    if (memo.has(key)) return memo.get(key);

    let bestCost = qtys.reduce((sum, q, i) => sum + q * singlePrices[i], 0);
    let bestSingles = qtys.slice();
    let bestDeals = new Array(dealsList.length).fill(0);

    for (let d = 0; d < dealsList.length; d++) {
      const req = dealReqs[d];
      let maxTimes = Infinity;
      for (let i = 0; i < n; i++) {
        if (req[i] > 0) {
          maxTimes = Math.min(maxTimes, Math.floor(qtys[i] / req[i]));
        }
      }
      if (!Number.isFinite(maxTimes) || maxTimes <= 0) continue;

      for (let times = 1; times <= maxTimes; times++) {
        const nextQtys = qtys.slice();
        for (let i = 0; i < n; i++) {
          if (req[i] > 0) {
            nextQtys[i] -= req[i] * times;
          }
        }

        const sub = dfs(nextQtys);
        const totalCost = sub.cost + dealsList[d].price * times;

        if (totalCost < bestCost) {
          bestCost = totalCost;
          bestSingles = sub.singles.slice();
          bestDeals = sub.dealCounts.slice();
          bestDeals[d] += times;
        }
      }
    }

    const result = {
      cost: bestCost,
      dealCounts: bestDeals,
      singles: bestSingles,
    };
    memo.set(key, result);
    return result;
  }

  const baselineTotal = computeBaselineTotal(cart, productsList);
  const root = dfs(quantities);
  const optimizedTotal = root.cost;
  const savings = +(baselineTotal - optimizedTotal).toFixed(2);

  const plan = [];

  root.dealCounts.forEach((count, dIdx) => {
    if (count <= 0) return;
    const deal = dealsList[dIdx];
    plan.push({
      type: 'deal',
      id: deal.id,
      name: deal.name,
      quantity: count,
      unitPrice: deal.price,
    });
  });

  root.singles.forEach((qty, pIdx) => {
    if (qty <= 0) return;
    const product = productsList[pIdx];
    plan.push({
      type: 'single',
      id: product.id,
      name: product.name,
      quantity: qty,
      unitPrice: product.price,
    });
  });

  return {
    baselineTotal: +baselineTotal.toFixed(2),
    optimizedTotal: +optimizedTotal.toFixed(2),
    savings,
    plan,
  };
}

function buildCartEntries(cart, productsList) {
  const map = new Map(productsList.map((p) => [p.id, p]));
  return cart
    .map((item) => {
      const product = map.get(item.productId);
      if (!product) return undefined;
      return {
        ...item,
        name: product.name,
        unitPrice: product.price,
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export default function App() {
  const [cart, setCart] = useState([]);
  const [optimization, setOptimization] = useState(null);

  const cartEntries = useMemo(() => buildCartEntries(cart, products), [cart]);
  const baselineTotal = useMemo(() => computeBaselineTotal(cart, products), [cart]);

  const hasItems = cartEntries.length > 0;

  const handleAddToCart = (productId) => {
    setOptimization(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === productId);
      if (!existing) {
        return [...prev, { productId, quantity: 1 }];
      }
      return prev.map((c) =>
        c.productId === productId ? { ...c, quantity: c.quantity + 1 } : c,
      );
    });
  };

  const handleChangeQuantity = (productId, delta) => {
    setOptimization(null);
    setCart((prev) =>
      prev
        .map((c) =>
          c.productId === productId ? { ...c, quantity: c.quantity + delta } : c,
        )
        .filter((c) => c.quantity > 0),
    );
  };

  const handleClearCart = () => {
    setOptimization(null);
    setCart([]);
  };

  const handleOptimize = () => {
    const result = optimizeCart(cart, products, deals);
    setOptimization(result);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <header className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              McDonald&apos;s Cart Optimizer
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">
              Build your order and let the app check if switching individual items to menus or deals
              would make it cheaper.
            </p>
          </div>
          <div className="rounded-full bg-yellow-400/10 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-yellow-300 ring-1 ring-yellow-500/40">
            Smart Menu Suggestions
          </div>
        </header>

        <main className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)]">
          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-100">Menu</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <article
                  key={product.id}
                  className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/60 p-4 shadow-sm shadow-black/40 transition hover:-translate-y-0.5 hover:border-yellow-500/70 hover:shadow-yellow-500/20"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-50">{product.name}</h3>
                      <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-300">
                        {product.category}
                      </span>
                    </div>
                    <p className="mt-3 text-lg font-semibold text-yellow-300">
                      {currency(product.price)}
                    </p>
                  </div>
                  <button
                    onClick={() => handleAddToCart(product.id)}
                    className="mt-4 inline-flex items-center justify-center rounded-full bg-yellow-400 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-sm shadow-yellow-500/40 transition hover:bg-yellow-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
                  >
                    Add to cart
                  </button>
                </article>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-slate-100">Your cart</h2>
              <button
                onClick={handleClearCart}
                disabled={!hasItems}
                className="text-xs font-medium text-slate-400 underline-offset-4 hover:text-slate-200 hover:underline disabled:cursor-not-allowed disabled:text-slate-600 disabled:no-underline"
              >
                Clear
              </button>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 shadow-sm shadow-black/40">
              {!hasItems ? (
                <p className="text-sm text-slate-400">Your cart is empty. Add some items first.</p>
              ) : (
                <div className="space-y-4">
                  <ul className="divide-y divide-slate-800">
                    {cartEntries.map((entry) => (
                      <li key={entry.productId} className="flex items-center justify-between py-2">
                        <div>
                          <p className="text-sm font-medium text-slate-100">{entry.name}</p>
                          <p className="text-xs text-slate-400">
                            {currency(entry.unitPrice)} each
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="flex items-center rounded-full bg-slate-800/80 text-xs">
                            <button
                              onClick={() => handleChangeQuantity(entry.productId, -1)}
                              className="h-7 w-7 rounded-full text-slate-300 hover:bg-slate-700/80 hover:text-slate-50"
                            >
                              −
                            </button>
                            <span className="min-w-[2rem] text-center text-slate-50">
                              {entry.quantity}
                            </span>
                            <button
                              onClick={() => handleChangeQuantity(entry.productId, 1)}
                              className="h-7 w-7 rounded-full text-slate-300 hover:bg-slate-700/80 hover:text-slate-50"
                            >
                              +
                            </button>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-semibold text-slate-50">
                              {currency(entry.unitPrice * entry.quantity)}
                            </p>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="flex items-center justify-between border-top border-slate-800 pt-3 text-sm">
                    <span className="font-medium text-slate-200">Current total</span>
                    <span className="text-base font-semibold text-yellow-300">
                      {currency(baselineTotal)}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-4 shadow-sm shadow-black/40">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-100">Optimize order</h3>
                <button
                  onClick={handleOptimize}
                  disabled={!hasItems}
                  className="inline-flex items-center justify-center rounded-full bg-emerald-400 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-sm shadow-emerald-500/40 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                >
                  Optimize
                </button>
              </div>

              {!hasItems ? (
                <p className="text-xs text-slate-400">
                  Add some items to your cart and I&apos;ll see if menus or deals make it cheaper.
                </p>
              ) : !optimization ? (
                <p className="text-xs text-slate-400">
                  Click &quot;Optimize&quot; to calculate the best combination of menus and individual
                  items.
                </p>
              ) : optimization.savings <= 0 ? (
                <div className="space-y-2 text-xs text-slate-300">
                  <p className="font-medium text-emerald-300">
                    Good news: your current selection is already optimal.
                  </p>
                  <p className="text-slate-400">
                    Switching to menus or deals would not make this order cheaper.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <div className="space-y-1">
                      <p className="text-slate-300">
                        Baseline total:{' '}
                        <span className="font-semibold text-slate-100">
                          {currency(optimization.baselineTotal)}
                        </span>
                      </p>
                      <p className="text-slate-300">
                        Optimized total:{' '}
                        <span className="font-semibold text-emerald-300">
                          {currency(optimization.optimizedTotal)}
                        </span>
                      </p>
                    </div>
                    <div className="rounded-lg bg-emerald-500/10 px-3 py-2 text-right text-xs">
                      <p className="text-[11px] uppercase tracking-wide text-emerald-300">
                        You could save
                      </p>
                      <p className="text-base font-bold text-emerald-300">
                        {currency(optimization.savings)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-lg bg-slate-900/80 p-3 text-xs">
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Suggested combination
                    </p>
                    <ul className="space-y-1">
                      {optimization.plan.map((item) => (
                        <li key={`${item.type}-${item.id}`} className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-flex h-5 items-center justify-center rounded-full px-2 text-[10px] font-semibold uppercase tracking-wide ${
                                item.type === 'deal'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-slate-700/60 text-slate-200'
                              }`}
                            >
                              {item.type === 'deal' ? 'Deal' : 'Item'}
                            </span>
                            <span className="text-slate-100">
                              {item.quantity}× {item.name}
                            </span>
                          </div>
                          <span className="text-slate-300">
                            {currency(item.unitPrice * item.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-2 text-[11px] text-slate-500">
                      For example, a Big Mac + fries + drink will be replaced conceptually by a{' '}
                      <span className="font-semibold text-emerald-300">Big Mac Menu</span> here if it
                      is cheaper than buying each item separately.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </section>
        </main>

        <footer className="mt-10 border-t border-slate-800 pt-4 text-xs text-slate-500">
          This is a demo app and not an official McDonald&apos;s tool. Prices and deals are
          illustrative only.
        </footer>
      </div>
    </div>
  );
}

