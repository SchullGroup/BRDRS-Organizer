import { Button } from "@/components/ui/Button";
import { ArrowLeft, HelpCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";

export const NotFound = () => {
  const navigate = useNavigate();
  return (
    <div className="flex h-screen items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <HelpCircle className="h-8 w-8 stroke-3 text-blue-400" />
        <h1 className="text-6xl font-bold text-gray-900">404 - Not Found</h1>
        <p className="text-lg text-gray-500">
          We couldn't find the page you're looking for.
        </p>
        <Button onClick={() => navigate(-1)}>
          Go back <ArrowLeft />
        </Button>
      </div>
    </div>
  );
};
