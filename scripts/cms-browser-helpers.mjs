// Shared steps for the CMS browser scripts. The suite runner hands these to
// every script on its env (`env.signIn`, `env.openSection`, `env.openCollection`),
// so a change to how the CMS signs in or lays out a site is fixed here once.
//
// The CMS opens on the agency's workspace dashboard. A site's editor lives at
// /workspaces/<workspace>/<site>, with its sections (CMS, Pages, Assets, Forms,
// Ecommerce, People, Settings) in the "Site" navigation.

/** Collections that live in the Ecommerce section rather than CMS, by their sidebar label. */
const ECOMMERCE_COLLECTIONS = new Set(["Orders", "Discounts", "Products", "Categories"]);

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * @param {{ cms: string }} env `cms` is the site's address in the CMS, e.g.
 *   http://localhost:5194/workspaces/default/main.
 */
export function cmsHelpers(env) {
  const siteNav = (page) => page.getByRole("navigation", { name: "Site", exact: true });

  /**
   * Opens the site, signs in if asked to, and waits for the site's editor.
   * Returns the session token and the headers for API calls made as that person.
   */
  async function signIn(page, { email = "suite@example.test", password = "audit-local" } = {}) {
    await page.goto(env.cms);
    const emailBox = page.getByRole("textbox", { name: "Email", exact: true });
    // A cold dev server takes a while to serve the first page.
    await Promise.race([emailBox.waitFor({ timeout: 60000 }), siteNav(page).waitFor({ timeout: 60000 })]).catch(() => undefined);
    if (await emailBox.isVisible()) {
      await emailBox.fill(email);
      await page.getByRole("textbox", { name: "Password", exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
    }
    await siteNav(page).waitFor({ timeout: 60000 });
    const token = await page.evaluate(() => JSON.parse(localStorage.getItem("three-acts:cms-session:v1")).session.token);
    return { token, headers: { Authorization: `Bearer ${token}` } };
  }

  /** Opens one of the site's sections: "CMS", "Pages", "Assets", "Forms", "Ecommerce", "People" or "Settings". */
  async function openSection(page, name) {
    const button = siteNav(page).getByRole("button", { name, exact: true });
    if ((await button.getAttribute("aria-current")) !== "page") await button.click();
  }

  /** Opens a collection's records by its sidebar label (e.g. "Articles", "Products") and waits for its table. */
  async function openCollection(page, label) {
    const section = ECOMMERCE_COLLECTIONS.has(label) ? "Ecommerce" : "CMS";
    await openSection(page, section);
    const nav = page.getByRole("navigation", { name: `${section === "CMS" ? "Collections" : section}: collections`, exact: true });
    await nav.getByRole("button", { name: new RegExp(`^${escape(label)}\\s+\\d+$`) }).click();
    const grid = page.getByRole("grid", { name: `${label} table`, exact: true });
    await grid.waitFor();
    return grid;
  }

  return { signIn, openSection, openCollection };
}
