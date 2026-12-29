"use client";
import { useEffect } from "react";

export default function ManagedScroll({ active }: { active: boolean }) {
  useEffect(() => {
    if (!active) return;
    const el = document.getElementById("managed-packages");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [active]);
  return null;
}
