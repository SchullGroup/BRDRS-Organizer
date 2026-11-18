import { Outlet } from "react-router-dom";

export const AppLayout = () => (
  <div className="min-h-screen bg-white">
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Outlet />
    </main>
  </div>
);
