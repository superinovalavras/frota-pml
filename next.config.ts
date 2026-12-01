import type { NextConfig } from "next";

const supabaseHost = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL
      ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
      : undefined;
  } catch {
    return undefined;
  }
})();

const nextConfig: NextConfig = {
  // Rotas antigas (fase 2b): Agenda + Agendamentos viraram Reservas, e a
  // Administração foi dividida em Equipe, Unidades e Configurações.
  async redirects() {
    return [
      { source: "/agenda", destination: "/reservas", permanent: false },
      {
        source: "/agendamentos",
        destination: "/reservas?modo=lista",
        permanent: false,
      },
      { source: "/admin", destination: "/configuracoes", permanent: false },
    ];
  },
  images: {
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
};

export default nextConfig;
