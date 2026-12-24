/** Whitelabel never falls back to these; it must set its own branding. */
export const DEFAULT_APP_NAME = "CiteStream";
export const DEFAULT_APP_ICON = "/icons/elmo-icon.svg";
export const DEFAULT_APP_URL = "http://localhost:3000/";

/** Per-provider anchors are appended, so this must stay the page itself, not the docs index. */
export const PROVIDERS_DOCS_URL = "https://www.elmohq.com/docs/user-guide/providers";
export const COUNTRIES_DOCS_URL = "https://www.elmohq.com/docs/user-guide/countries-and-languages";

/** The public docs, for the hosted product. In the app itself the API and MCP
 * pages document the deployment the viewer is signed in to. */
export const API_DOCS_URL = "https://www.elmohq.com/docs/api";

/** Public identifier for the support chat, shared by the app and the marketing site. */
export const CRISP_WEBSITE_ID = "2f79a110-4e29-41a8-b45d-4993df6ff487";

export const ELMO_BRAND_COLOR = "#0f3345";
export const ELMO_BRAND_FONT = "Titan One";
export const ELMO_THEME_COLOR = "#0f3345";
export const ELMO_BACKGROUND_COLOR = "#ffffff";

/**
 * Whitelabel overrides these via VITE_CHART_COLORS. The first is the brand's own petrol, and hue
 * order is load-bearing: charts assign colors by slot, and every pair of the first five stays
 * apart on white under protanopia and deuteranopia.
 */
export const DEFAULT_CHART_COLORS = [
	// Base
	"#005f8a",
	"#c2512f",
	"#d09a1c",
	"#3fb39a",
	"#a869b5",
	"#6d8b2f",
	"#5b7fc4",
	"#a5662a",
	"#4a9ad1",
	"#c2607f",
	"#7550a8",
	// Dark
	"#004465",
	"#9b2c01",
	"#9b7103",
	"#0b8671",
	"#82458e",
	"#4c6701",
	"#3a5b9d",
	"#804600",
	"#1b72a6",
	"#993b5c",
	"#583288",
	// Light
	"#629bc0",
	"#ec8d71",
	"#ebbf6c",
	"#80d4bf",
	"#d09cdb",
	"#9eb973",
	"#90afe9",
	"#d19c6f",
	"#84c2ef",
	"#e895ad",
	"#a98dd7",
	// Muted
	"#4b7590",
	"#be7762",
	"#cdac6f",
	"#7cbaa9",
	"#ad86b5",
	"#859965",
	"#7b93be",
	"#a98160",
	"#7aa8ca",
	"#c08192",
	"#8470a7",
	// Deep
	"#012e45",
	"#6d1c01",
	"#6d4e00",
	"#0a5e4e",
	"#5c2b67",
	"#344700",
	"#233e73",
	"#592f01",
	"#004f79",
	"#6f233e",
	"#3d1e63",
];

/** Here rather than beside the auth server so the deployment policy rules can
 * read it without pulling better-auth and a database pool into them. */
export const MCP_PATH = "/api/mcp";

/** Where an interrupted MCP sign-in resumes. Named here so the sign-in page
 * need not know the auth base path or the plugin's own. */
export const MCP_AUTHORIZE_ENDPOINT = "/api/auth/oauth2/authorize";

export const API_KEY_RATE_LIMIT_PER_MINUTE = 1_000;
export const API_KEY_PREFIX = "elmo_";
