import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { HomePage } from "@/pages/HomePage";
import { NotFound } from "@/pages/NotFoundPage";

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [{ path: "/", element: <HomePage /> }],
  },
  { path: "*", element: <NotFound /> },
]);

export const AppRouter = () => <RouterProvider router={router} />;
