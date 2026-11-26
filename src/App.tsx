import { AuthProvider } from "./stores/AuthProvider";
import { AppRouter } from "./routes";

function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}

export default App;
