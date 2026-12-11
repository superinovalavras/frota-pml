"use client";

import dynamic from "next/dynamic";

/** A TV lê a config do localStorage: carrega só no navegador. */
export const TvPagina = dynamic(() => import("./tv-app").then((m) => m.TvApp), { ssr: false });
