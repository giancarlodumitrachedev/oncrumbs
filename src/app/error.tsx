"use client";

import { ErrorState } from "@/components/states";
import styles from "./error.module.css";

export interface HomeErrorProps {
  error: unknown;
  reset: () => void;
  retry?: () => void;
}

function getErrorDigest(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string"
  ) {
    const digest = (error as { digest: string }).digest.trim();
    return digest.length > 0 ? digest : undefined;
  }
  return undefined;
}

export default function HomeError({ error, reset, retry }: HomeErrorProps) {
  const digest = getErrorDigest(error);
  const handleRetry = retry ?? reset;

  return (
    <main className={styles.main}>
      <ErrorState
        headingAs="h1"
        pose="shocked"
        poseSize="lg"
        description="Something broke while loading this page. Try again, or head back to all weekend deals."
        digest={digest}
        onRetry={handleRetry}
        homeHref="/"
      />
    </main>
  );
}
