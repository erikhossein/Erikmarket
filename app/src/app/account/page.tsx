"use client";

import Link from "next/link";
import ProfileEditor from "./profile-editor";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type User = {
  id?: string;
  name?: string;
  email?: string | null;
  phone?: string | null;
  role?: string;
};

const menu = [
  { id: "overview", icon: "⌂", title: "داشبورد" },
  { id: "orders", icon: "▣", title: "سفارش‌های من", href: "/account/orders" },
  { id: "addresses", icon: "⌖", title: "آدرس‌های من", href: "/account/addresses" },
  { id: "favorites", icon: "♡", title: "علاقه‌مندی‌ها", href: "/account/favorites" },
  { id: "recently-viewed", icon: "◷", title: "بازدیدهای اخیر", href: "/account/recently-viewed" },
  { id: "support", icon: "؟", title: "پشتیبانی", href: "/account/support" },
  { id: "notifications", icon: "♧", title: "اعلان‌ها", href: "/account/notifications" },
  { id: "profile", icon: "♙", title: "اطلاعات حساب" },
];

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [active, setActive] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [orderCount, setOrderCount] = useState<number | null>(null);
  const [addressCount, setAddressCount] = useState<number | null>(null);
  const [favoriteCount, setFavoriteCount] = useState<number | null>(null);
  const [recentOrders, setRecentOrders] = useState<Array<{ id: string; orderNumber?: string; status: string; totalAmount: number | string; createdAt: string }>>([]);

  useEffect(() => {
    let cancelled = false;

    async function loadAccount() {
      try {
        const response = await fetch("/api/auth/me", {
          method: "GET",
          credentials: "include",
          cache: "no-store",
        });

        const data = await response.json();

        if (!response.ok || !data.authenticated || !data.user) {
          router.replace("/login");
          return;
        }

        if (!cancelled) setUser(data.user);
      } catch {
        if (!cancelled) router.replace("/login");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadAccount();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function loadSummary() {
      const requests = await Promise.allSettled([
        fetch("/api/account/orders", { credentials: "include", cache: "no-store" }),
        fetch("/api/address", { credentials: "include", cache: "no-store" }),
        fetch("/api/favorites", { credentials: "include", cache: "no-store" }),
      ]);
      const [ordersResult, addressesResult, favoritesResult] = requests;
      if (cancelled) return;
      if (ordersResult.status === "fulfilled" && ordersResult.value.ok) {
        const data = await ordersResult.value.json();
        const orders = Array.isArray(data.orders) ? data.orders : [];
        setOrderCount(orders.length);
        setRecentOrders(orders.slice(0, 3));
      }
      if (addressesResult.status === "fulfilled" && addressesResult.value.ok) {
        const data = await addressesResult.value.json();
        setAddressCount(Array.isArray(data.addresses) ? data.addresses.length : 0);
      }
      if (favoritesResult.status === "fulfilled" && favoritesResult.value.ok) {
        const data = await favoritesResult.value.json();
        setFavoriteCount(Array.isArray(data.favorites) ? data.favorites.length : 0);
      }
    }
    loadSummary();
    return () => { cancelled = true; };
  }, []);

  const activeTitle = menu.find((item) => item.id === active)?.title;

  if (loading) {
    return (
      <main className="loading" dir="rtl">
        <div className="loader" />
        <p>در حال دریافت اطلاعات حساب شما...</p>
        <style jsx>{`
          .loading {
            min-height: 100vh;
            display: grid;
            place-content: center;
            justify-items: center;
            background: #f7f8f6;
            color: #183c31;
            font-family: Tahoma, sans-serif;
          }
          .loader {
            width: 38px;
            height: 38px;
            border: 4px solid #dce8e1;
            border-top-color: #176b4b;
            border-radius: 50%;
            animation: spin 0.8s linear infinite;
          }
          @keyframes spin {
            to { transform: rotate(360deg); }
          }
        `}</style>
      </main>
    );
  }

  if (!user) return null;

  return (
    <main className="account" dir="rtl">
      <header className="topbar">
        <Link className="brand" href="/">ERIK<span>SPORT</span></Link>
        <Link href="/" className="back">بازگشت به فروشگاه ←</Link>
      </header>

      <div className="layout">
        <aside className="sidebar">
          <div className="user-card">
            <div className="avatar">{(user.name || "ک").charAt(0)}</div>
            <div className="user-name">{user.name || "کاربر Eriksport"}</div>
            <div className="user-email">{user.email || user.phone || "خوش آمدید"}</div>
            <span className="status">حساب کاربری فعال</span>
          </div>

          <nav className="navigation">
            {user.role !== "SELLER" && (
              <Link href="/account/seller-application" className="nav-item">
                <span className="nav-icon">🏪</span> درخواست فروشندگی
              </Link>
            )}
            {user.role === "SELLER" && (
              <>
                <Link href="/account/seller" className="nav-item">
                  <span className="nav-icon">▦</span> داشبورد فروشنده
                </Link>
                <Link href="/account/seller-orders" className="nav-item">
                  <span className="nav-icon">📦</span> سفارش‌های فروشگاه
                </Link>
                <Link href="/account/seller-finance" className="nav-item">
                  <span className="nav-icon">💳</span> مالی و تسویه‌حساب
                </Link>
                <Link href="/account/seller-questions" className="nav-item">
                  <span className="nav-icon">💬</span> پرسش‌های محصولات
                </Link>
                <Link href="/account/seller-products" className="nav-item">
                  <span className="nav-icon">🛍️</span> مدیریت محصولات
                </Link>
                <Link href="/account/seller-inventory" className="nav-item">
                  <span className="nav-icon">📦</span> موجودی و انبار
                </Link>
                <Link href="/account/seller-returns" className="nav-item">
                  <span className="nav-icon">↩️</span> مرجوعی‌ها
                </Link>
                <Link href="/account/seller-reviews" className="nav-item">
                  <span className="nav-icon">⭐</span> نظرات مشتریان
                </Link>
                <Link href="/account/seller-performance" className="nav-item">
                  <span className="nav-icon">📈</span> عملکرد فروشگاه
                </Link>
                <Link href="/account/seller-settings" className="nav-item">
                  <span className="nav-icon">⚙️</span> تنظیمات فروشگاه
                </Link>
              </>
            )}
            {menu.map((item) => item.href ? (
              <Link key={item.id} href={item.href} className="nav-item">
                <span className="nav-icon">{item.icon}</span>
                {item.title}
              </Link>
            ) : (
              <button
                key={item.id}
                onClick={() => setActive(item.id)}
                className={active === item.id ? "nav-item selected" : "nav-item"}
              >
                <span className="nav-icon">{item.icon}</span>
                {item.title}
                {active === item.id && <span className="arrow">‹</span>}
              </button>
            ))}
          </nav>

          <button className="logout" onClick={logout} disabled={loggingOut}>
            ↪ {loggingOut ? "در حال خروج..." : "خروج از حساب"}
          </button>
        </aside>

        <section className="content">
          <div className="welcome">
            <div>
              <div className="eyebrow">حساب کاربری من</div>
              <h1>{active === "overview" ? `سلام ${user.name || "دوست عزیز"}!` : activeTitle}</h1>
              <p>
                {active === "overview"
                  ? "به پنل کاربری Eriksport خوش آمدید."
                  : "مدیریت حساب و امکانات خرید شما در این بخش قرار دارد."}
              </p>
            </div>
            <div className="welcome-mark">E</div>
          </div>

          {active === "overview" && (
            <>
              <div className="stats">
                <div className="stat">
                  <span className="stat-icon">▣</span>
                  <strong>{orderCount === null ? "—" : orderCount.toLocaleString("fa-IR")}</strong>
                  <span>سفارش‌های من</span>
                </div>
                <div className="stat">
                  <span className="stat-icon">♡</span>
                  <strong>{favoriteCount === null ? "—" : favoriteCount.toLocaleString("fa-IR")}</strong>
                  <span>علاقه‌مندی‌ها</span>
                </div>
                <div className="stat">
                  <span className="stat-icon">⌖</span>
                  <strong>{addressCount === null ? "—" : addressCount.toLocaleString("fa-IR")}</strong>
                  <span>آدرس‌های ذخیره‌شده</span>
                </div>
              </div>

              <div className="section-card">
                <div className="section-heading">
                  <h2>دسترسی سریع</h2>
                  <span>مدیریت حساب شما</span>
                </div>
                <div className="quick-grid">
                  {user.role === "SELLER" && (
                    <>
                      <Link href="/account/seller" className="quick-item">
                        <span>▦</span><strong>داشبورد فروشنده</strong><small>نمای کلی فروشگاه و عملکرد ←</small>
                      </Link>
                      <Link href="/account/seller-orders" className="quick-item">
                        <span>📦</span><strong>سفارش‌های فروشگاه من</strong><small>مشاهده سفارش‌های مشتریان ←</small>
                      </Link>
                      <Link href="/account/seller-finance" className="quick-item">
                        <span>💳</span><strong>مالی و تسویه‌حساب فروشنده</strong><small>مشاهده موجودی و درخواست تسویه ←</small>
                      </Link>
                      <Link href="/account/seller-products" className="quick-item">
                        <span>🛍️</span><strong>مدیریت محصولات</strong><small>ثبت و ویرایش کالاهای فروشگاه ←</small>
                      </Link>
                      <Link href="/account/seller-inventory" className="quick-item">
                        <span>📦</span><strong>موجودی و انبار</strong><small>کنترل موجودی کالاها ←</small>
                      </Link>
                      <Link href="/account/seller-returns" className="quick-item">
                        <span>↩️</span><strong>درخواست‌های مرجوعی</strong><small>رسیدگی به مرجوعی مشتریان ←</small>
                      </Link>
                      <Link href="/account/seller-reviews" className="quick-item">
                        <span>⭐</span><strong>نظرات مشتریان</strong><small>مدیریت بازخورد خریداران ←</small>
                      </Link>
                      <Link href="/account/seller-performance" className="quick-item">
                        <span>📈</span><strong>عملکرد فروشگاه</strong><small>بررسی شاخص‌های عملکرد ←</small>
                      </Link>
                    </>
                  )}
                  {menu.slice(1).map((item) => item.href ? (
                    <Link key={item.id} href={item.href} className="quick-item">
                      <span>{item.icon}</span>
                      <strong>{item.title}</strong>
                      <small>مشاهده و مدیریت ←</small>
                    </Link>
                  ) : (
                    <button key={item.id} onClick={() => setActive(item.id)} className="quick-item">
                      <span>{item.icon}</span>
                      <strong>{item.title}</strong>
                      <small>مشاهده و مدیریت ←</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="section-card">
                <div className="section-heading">
                  <h2>آخرین سفارش‌ها</h2>
                  <Link href="/account/orders" className="text-xs font-bold text-emerald-700 hover:underline">مشاهده همه</Link>
                </div>
                {recentOrders.length ? (
                  <div className="recent-orders">
                    {recentOrders.map((order) => (
                      <div key={order.id} className="recent-order">
                        <div>
                          <strong>{order.orderNumber || "سفارش"}</strong>
                          <small>{new Date(order.createdAt).toLocaleDateString("fa-IR")}</small>
                        </div>
                        <div className="recent-order-total">
                          <strong>{Number(order.totalAmount).toLocaleString("fa-IR")} تومان</strong>
                          <small>{order.status === "PENDING" ? "در انتظار تأیید" : order.status === "CONFIRMED" ? "تأییدشده" : order.status === "PROCESSING" ? "در حال آماده‌سازی" : order.status === "SHIPPED" ? "ارسال‌شده" : order.status === "DELIVERED" ? "تحویل‌شده" : order.status}</small>
                        </div>
                      </div>
                    ))}
                    <Link href="/account/orders" className="all-orders">مشاهده همه سفارش‌ها ←</Link>
                  </div>
                ) : (
                  <div className="empty">
                    <div className="empty-icon">▣</div>
                    <strong>{orderCount === null ? "در حال دریافت سفارش‌ها..." : "هنوز سفارشی ثبت نکرده‌اید"}</strong>
                    <p>بعد از خرید، وضعیت سفارش‌هایتان در این قسمت نمایش داده می‌شود.</p>
                    <Link href="/products">رفتن به فروشگاه</Link>
                  </div>
                )}
              </div>
            </>
          )}

          {active === "orders" && (
            <div className="section-card">
              <div className="empty">
                <div className="empty-icon">▣</div>
                <strong>هنوز سفارشی ندارید</strong>
                <p>سفارش‌های ثبت‌شده شما در این قسمت نمایش داده خواهند شد.</p>
                <Link href="/">مشاهده محصولات</Link>
              </div>
            </div>
          )}

          {active === "addresses" && (
            <div className="section-card">
              <div className="section-heading"><h2>آدرس‌های من</h2></div>
              <div className="empty">
                <div className="empty-icon">⌖</div>
                <strong>هنوز آدرسی ثبت نشده است</strong>
                <p>بخش ثبت و مدیریت آدرس‌ها در مرحله اتصال به سرویس آدرس قرار دارد.</p>
              </div>
            </div>
          )}

          {active === "favorites" && (
            <div className="section-card">
              <div className="empty">
                <div className="empty-icon">♡</div>
                <strong>لیست علاقه‌مندی‌های شما خالی است</strong>
                <p>محصولات مورد علاقه‌تان پس از فعال‌شدن این قابلیت اینجا نمایش داده می‌شوند.</p>
                <Link href="/">رفتن به فروشگاه</Link>
              </div>
            </div>
          )}

          {active === "profile" && (
            <div className="section-card">
              <div className="section-heading"><h2>اطلاعات شخصی</h2></div>
              <ProfileEditor user={user} onSaved={(updatedUser) => setUser((current) => current ? { ...current, ...updatedUser } : current)} />
            </div>
          )}

          <footer>© Eriksport — تجربه‌ای متفاوت از خرید آنلاین</footer>
        </section>
      </div>

      <style jsx>{`
        * { box-sizing: border-box; }
        .account {
          min-height: 100vh;
          background: #f5f7f5;
          color: #20362e;
          font-family: Tahoma, Arial, sans-serif;
        }
        .topbar {
          height: 76px;
          padding: 0 6%;
          background: white;
          border-bottom: 1px solid #e8eee9;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .brand { color: #153f30; font-size: 23px; font-weight: 900; text-decoration: none; letter-spacing: -1px; }
        .brand span { color: #c49a52; }
        .back { color: #557064; text-decoration: none; font-size: 13px; }
        .layout {
          max-width: 1280px;
          margin: 34px auto;
          padding: 0 22px;
          display: grid;
          grid-template-columns: 260px minmax(0, 1fr);
          gap: 25px;
        }
        .sidebar, .section-card, .welcome {
          background: white;
          border: 1px solid #e8eee9;
          border-radius: 18px;
        }
        .sidebar { padding: 20px 14px; height: fit-content; }
        .user-card { text-align: center; padding: 12px 5px 22px; border-bottom: 1px solid #edf1ed; }
        .avatar {
          width: 66px; height: 66px; border-radius: 22px; margin: auto auto 12px;
          display: grid; place-items: center; background: #e6f0e9; color: #176b4b;
          font-size: 27px; font-weight: bold;
        }
        .user-name { font-size: 15px; font-weight: bold; }
        .user-email { color: #829087; font-size: 11px; margin-top: 8px; direction: ltr; }
        .status { display: inline-block; margin-top: 12px; padding: 6px 11px; border-radius: 20px; background: #e9f5ed; color: #27764d; font-size: 10px; }
        .navigation { display: grid; gap: 6px; padding: 18px 0; }
        .nav-item {
          position: relative; border: 0; background: transparent; color: #66776e;
          padding: 13px 12px; text-align: right; border-radius: 10px;
          font: inherit; font-size: 12px; cursor: pointer;
        }
        .nav-item:hover, .selected { background: #edf5ef; color: #176b4b; }
        .nav-icon { display: inline-block; width: 30px; font-size: 18px; vertical-align: middle; }
        .arrow { position: absolute; left: 13px; font-size: 21px; }
        .logout {
          width: 100%; padding: 13px; border: 1px solid #f1dddd; border-radius: 10px;
          color: #b34d4d; background: #fffafa; cursor: pointer; font: inherit; font-size: 12px;
        }
        .content { min-width: 0; }
        .welcome {
          min-height: 150px; padding: 25px 30px; display: flex;
          align-items: center; justify-content: space-between;
          background: linear-gradient(110deg, #123f30, #1d6448); color: white;
          overflow: hidden;
        }
        .eyebrow { color: #d7c18e; font-size: 11px; margin-bottom: 10px; }
        h1 { font-size: 24px; margin: 0 0 10px; }
        .welcome p { color: #d3e2d9; font-size: 12px; margin: 0; }
        .welcome-mark { color: #ffffff19; font-size: 110px; font-weight: 900; line-height: 1; }
        .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin: 18px 0; }
        .stat {
          background: white; border: 1px solid #e8eee9; border-radius: 15px;
          padding: 17px; display: grid; gap: 8px;
        }
        .stat-icon { color: #b58d4c; font-size: 22px; }
        .stat strong { font-size: 23px; color: #1b4e39; }
        .stat span:last-child { color: #819087; font-size: 11px; }
        .section-card { padding: 22px; margin-bottom: 17px; }
        .section-heading { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 18px; }
        h2 { font-size: 15px; margin: 0; }
        .section-heading span { color: #9aa59e; font-size: 10px; }
        .section-heading button { background: none; border: 0; color: #26714e; cursor: pointer; font: inherit; font-size: 11px; }
        .quick-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
        .quick-item {
          display: grid; gap: 9px; text-align: right; padding: 17px;
          background: #fafcf9; border: 1px solid #edf1ed; border-radius: 12px;
          cursor: pointer; color: #294438; font-family: inherit;
        }
        .quick-item > span { color: #b58d4c; font-size: 23px; }
        .quick-item strong { font-size: 12px; }
        .quick-item small { color: #87958c; font-size: 10px; }
        .recent-orders { display: grid; gap: 0; }
        .recent-order { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 15px 4px; border-bottom: 1px solid #edf1ed; }
        .recent-order > div { display: grid; gap: 6px; }
        .recent-order strong { font-size: 12px; }
        .recent-order small { color: #87958c; font-size: 10px; }
        .recent-order-total { text-align: left; }
        .all-orders { display: inline-block; margin-top: 15px; color: #26714e; font-size: 11px; font-weight: bold; text-decoration: none; }
        .empty { text-align: center; padding: 30px 12px; }
        .empty-icon { font-size: 38px; color: #b9c9bd; margin-bottom: 12px; }
        .empty strong { display: block; font-size: 13px; }
        .empty p { color: #89978e; font-size: 11px; line-height: 2; }
        .empty a { display: inline-block; margin-top: 8px; padding: 11px 20px; background: #176b4b; color: white; border-radius: 9px; text-decoration: none; font-size: 11px; }
        .profile-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px; }
        .field { padding: 15px; background: #fafcf9; border: 1px solid #edf1ed; border-radius: 10px; }
        .field label { display: block; color: #8a998f; font-size: 10px; margin-bottom: 10px; }
        .field div { font-size: 12px; overflow-wrap: anywhere; }
        .notice { margin-top: 18px; padding: 12px; background: #fff8e9; color: #8a6c34; border-radius: 9px; font-size: 10px; line-height: 2; }
        footer { text-align: center; color: #9aa59e; font-size: 10px; padding: 18px; }
        @media (max-width: 420px) {
          .topbar { padding: 0 12px; }
          .back { font-size: 10px; }
          .layout { padding: 0 9px; }
          .welcome { padding: 16px; }
          .welcome-mark { display: none; }
          .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .stat:last-child { grid-column: 1 / -1; }
          .section-card { padding: 13px; }
          .quick-grid { grid-template-columns: 1fr; }
          .recent-order { flex-direction: column; }
          .recent-order-total { text-align: right; }
          .navigation { margin-inline: -4px; }
          .nav-item { white-space: nowrap; }
        }
        @media (max-width: 760px) {
          .topbar { height: 65px; padding: 0 17px; }
          .brand { font-size: 19px; }
          .layout { display: flex; flex-direction: column; margin: 18px auto; padding: 0 13px; gap: 15px; }
          .sidebar { padding: 12px; }
          .user-card { display: grid; grid-template-columns: 52px 1fr; text-align: right; column-gap: 12px; align-items: center; padding: 8px 4px 14px; }
          .avatar { width: 48px; height: 48px; border-radius: 15px; grid-row: span 3; margin: 0; font-size: 20px; }
          .user-name, .user-email, .status { margin: 0; }
          .user-email { margin-top: 4px; }
          .status { width: fit-content; margin-top: 5px; }
          .navigation { display: flex; overflow-x: auto; padding: 12px 0; gap: 5px; }
          .nav-item { flex: 0 0 auto; padding: 10px; font-size: 10px; }
          .nav-icon { width: auto; margin-left: 5px; }
          .arrow { display: none; }
          .logout { padding: 10px; }
          .welcome { min-height: 125px; padding: 20px; }
          h1 { font-size: 19px; }
          .welcome-mark { font-size: 75px; }
          .stats { gap: 7px; }
          .stat { padding: 12px 9px; }
          .stat strong { font-size: 19px; }
          .stat span:last-child { font-size: 9px; }
          .section-card { padding: 16px; }
          .recent-order { align-items: flex-start; }
          .quick-grid { gap: 8px; }
          .quick-item { padding: 12px; }
          .profile-grid { grid-template-columns: 1fr; }
        }
      `}</style>
    </main>
  );
}
