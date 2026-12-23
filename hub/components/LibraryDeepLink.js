"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LibraryDeepLink({ aliases }) {
  const router = useRouter();
  useEffect(() => {
    function follow() {
      const id = window.location.hash.slice(1);
      if (!id || document.getElementById(id)) return;
      const target = aliases.find(([anchor]) => anchor === id);
      if (target) router.replace(target[1] + "#" + id);
    }
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [aliases, router]);
  return null;
}
