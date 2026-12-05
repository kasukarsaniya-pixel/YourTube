
"use client";

import { useState } from "react";
import CategoryTabs from "@/components/category-tabs";
import Videogrid from "@/components/Videogrid";
import { Suspense } from "react";

export default function Home() {
  const [selectedCategory, setSelectedCategory] = useState("All");

  return (
    <main className="flex-1 p-4">
      <CategoryTabs
        activeCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
      />

      <Suspense fallback={<div>Loading videos...</div>}>
        <Videogrid selectedCategory={selectedCategory} />
      </Suspense>
    </main>
  );
}
