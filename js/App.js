import React from "react";
import { RouterProvider } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import router from './router';

export default function App() {
  return (
    <ConfigProvider>
      <RouterProvider router={router} />
    </ConfigProvider>
  );
}
