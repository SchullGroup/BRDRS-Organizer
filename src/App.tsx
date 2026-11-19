import { AuthProvider } from "./stores/AuthProvider";
import { TripsProvider } from "./stores/TripsProvider";
import { AppRouter } from "./routes";

function App() {
  return (
    <AuthProvider>
      <TripsProvider>
        <AppRouter />
      </TripsProvider>
    </AuthProvider>
  );
}

export default App;
