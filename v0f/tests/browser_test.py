"""Run with python + playwright and Chromium while serving repo root at :8765."""
import json, os, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

def button(p,name): return p.get_by_role('button',name=name,exact=True)
def dialog(p): return p.locator('#dialog')
def click(p,name): button(p,name).click()
def wait_closed(p): expect(dialog(p)).not_to_be_visible()

def run():
 with sync_playwright() as w:
  browser=w.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
  ctx=browser.new_context(viewport={'width':360,'height':780},is_mobile=True,has_touch=True,accept_downloads=True)
  p=ctx.new_page(); errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto('http://127.0.0.1:8765/v0f/');click(p,'Попробовать на примере');expect(p.get_by_text('Оплатили 0 из 12')).to_be_visible();print('1 demo / mobile')
  expect(p.locator('.client')).to_have_count(12); p.get_by_role('searchbox').fill('0000000001');expect(p.locator('.client')).to_have_count(1);p.get_by_role('searchbox').fill('');expect(p.locator('.client')).to_have_count(12);print('2 search normalized')
  click(p,'Отметить оплату: Нурлан (пример)');assert p.evaluate("!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)");p.locator('textarea').fill('Тест');click(p,'Подтвердить');wait_closed(p);expect(p.get_by_text('Оплатили 1 из 12')).to_be_visible();print('3 payment and note')
  p.reload();expect(p.get_by_text('Оплатили 1 из 12')).to_be_visible();expect(p.get_by_text('✎ Тест')).to_be_visible();print('4 persistence')
  click(p,'Оплата подтверждена: Нурлан (пример)');click(p,'Отменить оплату');p.get_by_label('PIN (4–6 цифр)').fill('1234');p.get_by_label('Повторите PIN').fill('1234');click(p,'Сохранить и продолжить');wait_closed(p);expect(p.get_by_text('Оплатили 0 из 12')).to_be_visible();print('5 PIN create and reversal')
  click(p,'Отметить оплату: Нурлан (пример)');click(p,'Подтвердить');wait_closed(p);click(p,'Оплата подтверждена: Нурлан (пример)');click(p,'Отменить оплату');p.get_by_label('Введите PIN-код').fill('1111');click(p,'Подтвердить');expect(p.get_by_text('Неверный PIN.')).to_be_visible();click(p,'Отмена');expect(p.get_by_text('Оплатили 1 из 12')).to_be_visible();print('6 wrong PIN does not cancel')
  p.get_by_role('button',name='Выбрать месяц и год').click();p.get_by_role('button',name='＋ Открыть',exact=False).click();expect(p.get_by_text('расчётный день',exact=False)).to_be_visible();p.get_by_label('Введите PIN-код').fill('1234');click(p,'Подтвердить');wait_closed(p);expect(p.get_by_text('Оплатили 0 из 12')).to_be_visible();expect(p.get_by_text('Отметки в этом месяце считаются предоплатой.',exact=False)).to_be_visible();print('7 new month with PIN warning')
  p.get_by_role('button',name='Выбрать месяц и год').click();p.locator('.period-list button').nth(1).click();wait_closed(p);expect(p.get_by_text('Оплатили 1 из 12')).to_be_visible();expect(p.get_by_text('Прошлый месяц.',exact=False)).to_be_visible();print('8 previous history intact')
  click(p,'Подключить Telegram');p.get_by_label('Ссылка на Telegram-канал').fill('https://t.me/example_test_channel');click(p,'Сохранить ссылку');expect(p.get_by_role('button',name='Telegram · ссылка')).to_be_visible();click(p,'Telegram · ссылка');expect(p.get_by_text('Автоотправка пока не подключена.',exact=False)).to_be_visible();click(p,'Отмена');print('9 Telegram link only clearly labelled')
  click(p,'Настройки')
  with p.expect_download() as d: p.get_by_role('button',name='Сохранить резервную копию',exact=False).click()
  download=d.value;tmp=Path(tempfile.gettempdir())/'astra-test.json';download.save_as(tmp);backup=json.loads(tmp.read_text());assert len(backup['periods'])==2 and any(h['type']=='reverse' for h in backup['history']);print('10 backup and audit')
  p.locator('#import').set_input_files(str(tmp));expect(p.get_by_text('Восстановить резервную копию?')).to_be_visible();click(p,'Восстановить');p.get_by_label('Введите PIN-код').fill('1234');click(p,'Подтвердить');wait_closed(p);expect(p.get_by_text('Оплатили 0 из 12')).to_be_visible();print('11 restore')
  p.evaluate('navigator.serviceWorker.ready');p.reload();p.wait_for_function('navigator.serviceWorker.controller !== null');ctx.set_offline(True);p.reload();expect(p.get_by_text('Оплатили 0 из 12')).to_be_visible();click(p,'Отметить оплату: Марат (пример)');click(p,'Подтвердить');wait_closed(p);expect(p.get_by_text('Оплатили 1 из 12')).to_be_visible();expect(p.get_by_text('Без сети · данные на устройстве')).to_be_visible();p.reload();expect(p.get_by_text('Оплатили 1 из 12')).to_be_visible();print('12 offline reload and payment')
  assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth');p.screenshot(path='/tmp/astra-v0f-mobile.png',full_page=True);assert not errors,errors;print('13 no browser errors, no horizontal overflow');ctx.close();browser.close()
if __name__=='__main__': run()
