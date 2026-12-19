import { useContext, useEffect } from "react";
import { RegisterPanel } from "./TraceoraProvider";

// Register the panel for this provider's lifetime, even if the route or boundary unmounts.
export function TraceoraDevtools() {
  const register = useContext(RegisterPanel);
  useEffect(() => {
    register?.();
  }, [register]);
  return null;
}
