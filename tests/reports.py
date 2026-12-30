"""Test the standalone demo build served under /SIR-DISTRIBUTION/."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.set_default_timeout(8000)
    page.goto(os.getenv("URL", "http://127.0.0.1:4191/SIR-DISTRIBUTION/"))
    page.locator("article").first.wait_for()
    assert not page.get_by_text("Connexion API").count()
    page.get_by_text("Cartographie", exact=True).click()
    assert page.locator(".geo button").count() == 46
    page.locator(".filters select").nth(1).select_option("SDDV")
    assert 0 < page.locator(".geo button").count() < 46
    page.locator(".geo button").last.click()
    key = page.locator(".geo button[aria-pressed=true]").get_attribute("aria-label")
    page.get_by_text("Consulter la fiche").click()
    page.locator("h2").filter(has_text=key).wait_for()
    page.get_by_text("Rapports", exact=True).click()
    with page.expect_download() as download:
        page.get_by_text("Exporter CSV", exact=False).click()
    assert len(download.value.path().read_text(encoding="utf-8-sig").splitlines()) == 129
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.context.set_offline(True)
    page.reload()
    page.locator("article").first.wait_for()
    print("OK carte, filtres, fiche, CSV et rechargement hors ligne")
    browser.close()
