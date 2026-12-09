import "./index.css";

import Header from "./layouts/Header";
import Container from "./layouts/Container";
import Footer from "./layouts/Footer";

import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { QueryClientProvider } from "@tanstack/react-query";

import ConfigProvider from "./contexts/ConfigContext";
import { queryClient } from "./lib/queryClient";

export default function App() {
  return (
    <>
      <QueryClientProvider client={queryClient}>
        <ConfigProvider>
          <Header />
          <Container />
          <ToastContainer
            toastClassName="text-sm font-sans"
            position="bottom-center"
            autoClose={5000}
            hideProgressBar={false}
            newestOnTop={false}
            closeOnClick
            rtl={false}
            pauseOnFocusLoss
            stacked
            pauseOnHover
            theme="light"
          />
          <Footer />
        </ConfigProvider>
      </QueryClientProvider>
    </>
  );
}
