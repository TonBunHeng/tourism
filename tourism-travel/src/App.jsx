import AppRoutes from './routes/AppRoutes';
import ErrorBoundary from './components/common/ErrorBoundary';
import tourism_logo from './assets/images/tourism_logo.png';

function App() {
  return (
    <ErrorBoundary>
      <link rel="icon" type="image/png" href={tourism_logo} />
      <AppRoutes />
    </ErrorBoundary>
  );
}

export default App;
