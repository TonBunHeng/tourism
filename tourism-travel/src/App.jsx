import AppRoutes from './routes/AppRoutes';
import ErrorBoundary from './components/common/ErrorBoundary';
import tourism_logo from './assets/images/tourism_logo.png';
import AngkorVerseAdModal from './components/common/AngkorVerseAdModal';

function App() {
  return (
    <ErrorBoundary>
      <link rel="icon" type="image/png" href={tourism_logo} />
      <AppRoutes />
      <AngkorVerseAdModal />
    </ErrorBoundary>
  );
}

export default App;
