import { TripsProvider } from "./stores/TripsProvider";
import { AppRouter } from "./routes";

function App() {
  return (
    <TripsProvider>
      <AppRouter />
    </TripsProvider>
  );
}

export default App;
