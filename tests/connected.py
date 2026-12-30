"""Against a dedicated local Compose database and the production Vite preview."""
import os
import subprocess
import uuid
from playwright.sync_api import sync_playwright, expect

def access(*args):
    return subprocess.check_output(['docker','compose','exec','-T','api','php','api/access.php',*args],text=True).strip()

url=os.getenv('URL','http://localhost:4180')+'/#api'
name=str(uuid.uuid4())
agent=access(name,'submit','SDDV')
review=access(str(uuid.uuid4()),'review','SDDV')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page()
    page.set_default_timeout(12000)
    page.on('pageerror',lambda e:print(e))
    page.on('dialog',lambda d:d.accept())
    def click(text):
        page.get_by_text(text,exact=True).filter(visible=True).first.click()
    def login(token):
        page.locator('[name=token]').fill(token)
        click('Se connecter')
        page.get_by_text('Synchronisation terminée',exact=False).wait_for()
    page.goto(url.removesuffix("#api"))
    click("Connexion API")
    login(agent)
    page.evaluate('navigator.serviceWorker.ready.then(()=>true)')
    page.wait_for_function('!!navigator.serviceWorker.controller')
    page.context.set_offline(True)
    click('Nouvelle intervention')
    click('Suivant')
    def select(i):page.locator(f'[id="{i}"]').select_option(index=1)
    for i in [3,4,5]:select(i)
    click('Suivant')
    click('Enregistrer le brouillon')
    page.get_by_text('Reprendre').wait_for()
    page.reload()
    click('Reprendre')
    expect(page.locator('[id="7"]')).to_be_disabled()
    for i in [6,8,10,11]:select(i)
    click('Suivant')
    select(13)
    page.locator('[id="14"]').fill('15')
    click('Aucun')
    click('Suivant')
    for i in range(16,21):select(i)
    click('Suivant')
    page.locator('textarea').fill('Test hors ligne')
    page.locator('input[multiple]').set_input_files(dict(name='test.pdf',mimeType='application/pdf',buffer=b'%PDF-1.4\n%%EOF'))
    click('Vérifier et transmettre')
    click('Confirmer la mise en attente')
    page.get_by_text('En attente ·',exact=False).wait_for()
    page.reload()
    page.get_by_text('En attente ·',exact=False).wait_for()
    page.context.set_offline(False)
    item=page.locator('section button').filter(has_text='· Transmise').first
    number=item.inner_text().split(' · ')[0]
    item.click()
    with page.expect_download() as download:click('test.pdf')
    assert download.value.path().read_bytes()==b'%PDF-1.4\n%%EOF'
    click('Retour')
    access('deny',name,'submit')
    click('Actualiser')
    expect(page.get_by_text('Nouvelle intervention')).to_have_count(0)
    click('Déconnexion')
    login(review)
    page.get_by_text(number,exact=False).first.click()
    click('En validation')
    page.get_by_text(number+' · En validation').first.click()
    click('Validée')
    page.get_by_text(number+' · Validée').first.wait_for()
    assert not page.get_by_text('Nouvelle intervention').count()
    print('OK • hors connexion, reprise, pièce, habilitations et validation')

    click('Déconnexion')
    click('Retour à la démonstration')
    page.locator('article').first.wait_for()
