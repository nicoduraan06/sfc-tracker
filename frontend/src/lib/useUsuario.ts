"use client";

import type { User } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

// undefined = comprobando la sesión; null = sin sesión; User = con sesión
export function useUsuario() {
  const [usuario, setUsuario] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_evento, session) => {
      const nuevo = session?.user ?? null;
      // Al volver a la app la sesión se renueva sola y llega otro objeto del
      // mismo usuario: si no ha cambiado nada, se queda el de antes (si no, todo
      // lo que depende del usuario se vuelve a ejecutar, como la bienvenida)
      setUsuario((antes) =>
        antes && nuevo && antes.id === nuevo.id && antes.updated_at === nuevo.updated_at ? antes : nuevo,
      );
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return usuario;
}