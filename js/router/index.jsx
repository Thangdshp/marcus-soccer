import { createBrowserRouter } from 'react-router-dom';
import Home from '../pages/Home';
import LoginPage from '../pages/Login';
import FormationBuilder from '../pages/FormationBuilder';
import CaptainDraft from '../components/CaptainDraft';

const router = createBrowserRouter([
  {
    path: '/',
    element: <Home />,
  },
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/formation',
    element: <FormationBuilder />,
  },
  {
    path: '/captain-draft',
    element: <CaptainDraft />,
  }
], {
  future: {
    v7_startTransition: true,
  },
});

export default router; 