import { createBrowserRouter } from 'react-router-dom';
import Home from '../pages/Home';
import LoginPage from '../pages/Login';
import FormationBuilder from '../pages/FormationBuilder';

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
  }
], {
  future: {
    v7_startTransition: true,
  },
});

export default router; 