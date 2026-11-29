"use client";
import { usePathname } from "next/navigation";
import AppBar from "@/components/AppBar";
import BottomTabBar from "@/components/BottomTabBar";
import AttendanceGate from "@/components/AttendanceGate";

export default function ClientLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const pathname = usePathname();
  const isLoginPage = pathname === '/login';

  return (
    <>
      {!isLoginPage && <AppBar />}
      <div className={`main-content${isLoginPage ? '' : ' has-bottom-bar'}`}>
        {!isLoginPage && <AttendanceGate />}
        {children}
      </div>
      {!isLoginPage && <BottomTabBar className="bottom-tab-bar" />}
    </>
  );
}
