import { Suspense } from "react";
import MyPageContent from "./mypage-content";
import NavigationLoading from "../navigation-loading";

export default function MyPage() {
  return <Suspense fallback={<NavigationLoading account />}><MyPageContent /></Suspense>;
}
