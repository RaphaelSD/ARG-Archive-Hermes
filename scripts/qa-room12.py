"""Run against a local Next.js server. Requires Python Playwright and Chromium or WebKit."""
import os
import re
from playwright.sync_api import sync_playwright, expect

URL = "http://127.0.0.1:3000"


def check_map_and_synthesis(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 740})
    page.set_default_timeout(5500)
    page.goto(URL + "/cases/001", wait_until="networkidle")
    action = lambda name: page.get_by_role("button", name=name, exact=True).first
    page.locator("#synthesis").click()
    dialog = page.get_by_role("dialog")
    expect(dialog).to_contain_text("Нужной улики пока нет")
    expect(action("ПРОВЕРИТЬ СВЯЗЬ")).to_be_disabled()
    dialog.get_by_role("button", name="Осмотреть номер", exact=True).click()
    expect(page.get_by_title("Осмотреть: Зеркало")).to_be_visible()
    action("КАРТА").click()
    expect(dialog).to_contain_text("Осмотрено 0 из 2")
    expect(action("К следующей метке")).to_have_count(0)
    action("Осмотреть место").click()
    action("Вернуться к карте").click()
    expect(dialog).to_contain_text("Осмотрено 1 из 2")
    action("К следующей метке").click()
    expect(page.get_by_label("Фестиваль Riverside")).to_have_attribute("aria-pressed", "true")
    expect(dialog).not_to_contain_text("Изучить:")
    action("Осмотреть место").click()
    page.keyboard.press("Escape")
    expect(dialog).to_contain_text("Осмотрено 2 из 3")
    expect(page.get_by_label("Таксофон у старой автобусной станции")).to_be_visible()
    expect(action("Протокол осмотра")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.reload(wait_until="networkidle")
    action("КАРТА").click()
    expect(dialog).to_contain_text("Осмотрено 2 из 3")
    page.get_by_label("Фестиваль Riverside").click()
    dialog.get_by_role("button").filter(has_text="Изучить:").first.click()
    expect(dialog).to_have_count(0)
    expect(page.locator("#case-viewer")).to_contain_text("Riverside")
    expect(page.locator("#case-viewer article header")).to_contain_text("11.10.1999")
    page.locator("#synthesis").click()
    dialog.get_by_role("button").filter(has_text="Пропажа").click()
    dialog.get_by_role("button", name="Открыть опись", exact=True).click()
    expect(page.locator("#case-viewer")).to_contain_text("Опись личных вещей")
    page.close()
    print("Map and synthesis passed", width)


def check_first_steps(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 844})
    page.goto(URL + "/cases/001", wait_until="networkidle")
    brief = page.locator(".brief, .case-brief")
    start = brief.get_by_role("button", name="Открыть фото", exact=True)
    progress = page.locator("progress[aria-label='Прогресс расследования']")
    expect(progress).to_have_attribute("value", "5")
    expect(progress).to_be_in_viewport()
    expect(start).to_be_in_viewport()
    start.click()
    expect(brief).to_contain_text("0 из 2")
    page.locator("#case-viewer img").first.evaluate("image => image.decode()")
    expect(brief).to_be_in_viewport(ratio=0.95)
    mirror = page.get_by_title("Осмотреть: Зеркало")
    expect(mirror).to_be_in_viewport()
    mirror.click()
    back = brief.get_by_role("button", name="К снимку", exact=True)
    expect(back).to_be_in_viewport()
    back.click()
    expect(brief).to_contain_text("1 из 2")
    page.get_by_title("Осмотреть: Тумбочка").click()
    expect(brief.get_by_role("button", name="К журналу")).to_be_visible()
    expect(progress).to_have_attribute("value", "20")
    if width >= 1024:
        field = page.get_by_placeholder("Поиск по делу")
        for text in ["Место: Гостиница Pinecrest, второй этаж, номер 12.", "Пайнкрест 12", "Р-01"]:
            field.fill(text)
            field.press("Enter")
            expect(mirror).to_be_visible()
            page.keyboard.press("Escape")
            expect(mirror).not_to_be_visible()
    brief.get_by_role("button", name="К журналу").click()
    porter = brief.get_by_role("button", name="К портье")
    expect(page.locator("#case-viewer article header")).to_contain_text("11–12.10.1999")
    expect(porter).to_be_in_viewport()
    porter.click()
    expect(page.get_by_text("Начните с любого вопроса", exact=False)).to_be_visible()
    buttons = page.get_by_role("button")
    buttons.filter(has_text="Вы вели журнал посещений").click()
    expect(page.get_by_text("Чем можно проверить слова Рида?", exact=False)).to_be_visible()
    present = page.get_by_role("button", name="Предъявить улику свидетелю", exact=True)
    confirm = page.get_by_role("button", name="Предъявить свидетелю", exact=True)
    journal = buttons.filter(has_text="Журнал регистрации Pinecrest").last
    present.click()
    journal.click()
    page.keyboard.press("Escape")
    present.click()
    expect(confirm).to_be_disabled()
    buttons.filter(has_text="Рапорт патрульного").last.click()
    confirm.click()
    expect(page.get_by_text("Попробуйте другой материал", exact=False)).to_be_visible()
    expect(buttons.filter(has_text="вписана другой ручкой")).to_have_count(0)
    present.click()
    journal.click()
    confirm.click()
    expect(buttons.filter(has_text="Уточнить").filter(has_text="другой ручкой")).to_be_in_viewport(ratio=0.95)
    if width == 390:
        page.keyboard.press("Escape")
        porter.click()
    buttons.filter(has_text="Уточнить").filter(has_text="другой ручкой").click()
    buttons.filter(has_text="Уточнить").filter(has_text="Мне нужна правда").click()
    page.get_by_role("button", name="Открыть показания Рида", exact=True).click()
    expect(page.locator("#case-viewer")).to_contain_text("ВЫПИСКА ИЗ ОПРОСА")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.close()
    print("First steps passed", width)


def check_gallery(browser):
    page = browser.new_page(viewport={"width": 1440, "height": 720})
    page.goto(URL + "/cases/001", wait_until="networkidle")
    field = page.get_by_placeholder("Поиск по делу")

    def search(text):
        field.fill(text)
        field.press("Enter")

    search("Pinecrest")
    for spot in ["Зеркало", "Тумбочка"]:
        page.get_by_title("Осмотреть: " + spot).click()
        page.keyboard.press("Escape")
    search("D02")
    page.get_by_role("button", name="Снимок руки", exact=True).click()
    search("P08")
    search("P01")
    expect(page.locator(".pager")).to_contain_text("1/8")
    photo = page.locator("#case-viewer .photo img")
    for width, height in [(1440, 720), (390, 844), (320, 568), (844, 390)]:
        page.set_viewport_size({"width": width, "height": height})
        for code in ["P01", "P02", "P03", "P04", "P06", "P07", "P08", "P09"]:
            search(code)
            expect(page.locator(".viewer-title small")).to_have_text(code)
            expect(page.locator("#case-viewer .photo")).to_have_attribute("style", re.compile("--ratio"))
            photo.evaluate("img => img.decode()")
            expect(photo).to_be_visible()
            w, h, ratio = photo.evaluate("img => [img.width, img.height, img.naturalWidth / img.naturalHeight]")
            assert abs(w - h * ratio) < 3, (width, code, "stretched")
            if width == 1440 and code == "P01":
                assert w > 730, "Photo is too small for the desk"
            page.get_by_role("button", name="Осмотреть", exact=True).click()
            zoom = page.locator("dialog .zoom-viewport")
            image = zoom.locator("img")
            expect(zoom.locator(".photo")).to_have_attribute("style", re.compile("--ratio"))
            image.evaluate("img => img.decode()")
            fitted = image.bounding_box()["width"]
            assert fitted >= w - 2, (width, code, "inspection shrank the image")
            page.get_by_role("button", name="Увеличить", exact=True).click()
            expect(page.locator("dialog .zoom-bar")).to_contain_text("150%")
            enlarged = image.bounding_box()
            area = zoom.bounding_box()
            assert abs(enlarged["width"] - fitted * 1.5) < 3, (width, code, "incorrect zoom", enlarged, fitted, area)
            for axis, size in [("x", "width"), ("y", "height")]:
                assert abs(enlarged[axis] + enlarged[size]/2 - area[axis] - area[size]/2) < 3, (width, code, "zoom drift", enlarged, area)
            page.keyboard.press("Escape")
            expect(zoom).to_have_count(0)
    page.close()
    print("All eight photos, fit and centered zoom passed")


def run(browser, width, account=False):
    context = browser.new_context(viewport={"width": width, "height": 900})
    page = context.new_page()
    page.set_default_timeout(15000)
    errors = []
    page.on("request", lambda r: errors.append(r.url) if
            r.url.startswith(("http:", "https:")) and not r.url.startswith(URL + "/") else None)
    if not account:
        page.on("request", lambda r: errors.append(r.url)
                if r.method == "POST" and "/api/" in r.url else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", lambda r: errors.append((r.status, r.url)) if r.status >= 400
            else None)

    def button(label):
        return page.get_by_role("button", name=label, exact=True).first

    def click(label):
        button(label).click()

    def submit(field, value):
        field.fill(value)
        field.press("Enter")

    def tag(value):
        submit(page.get_by_placeholder("Поиск по делу"), value)

    def search(value):
        submit(page.get_by_label("Поиск по архиву"), value)

    def close():
        page.get_by_title("Закрыть", exact=True).click()

    def question(part):
        page.get_by_role("button").filter(has_text=part).first.click()

    def check_width():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Horizontal overflow"

    def login():
        import uuid
        email = f"playtest-{uuid.uuid4().hex}@example.test"
        if page.url == "about:blank":
            page.goto(URL, wait_until="networkidle")
        for payload in [{"email":email},{"email":email, "consent":True, "consentVersion":"old"}]:
            assert page.request.post(URL + "/api/auth/request-code", data=payload).status == 400
        page.evaluate("""async email => {
          const post = (action, data) => fetch('/api/auth/' + action, {
            method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
          });
          const {devCode} = await (await post('request-code', {email, consent:true, consentVersion:'account-2026-12-26-v1'})).json();
          if (!devCode) throw new Error('Use a private test database with AUTH_DEV_SHOW_CODE=true and no SMTP');
          if (!(await post('verify-code', {email, code:devCode})).ok) throw new Error('Test login failed');
          const {user} = await (await fetch('/api/auth/me')).json();
          if (user?.email !== email) throw new Error('Test session unavailable');
        }""", email)

    def server():
        page.wait_for_load_state("networkidle")
        return page.evaluate("fetch('/api/progress?caseId=001').then(response => response.json())")

    if account:
        login()
    page.goto(URL, wait_until="networkidle")
    expect(page.get_by_text("Комната 12", exact=True).first).to_be_visible()
    check_width()
    page.locator('a[href="/cases/001"]').first.click()
    expect(page.get_by_placeholder("Поиск по делу")).to_be_visible()
    check_width()
    if not account and width == 1440:
        page.evaluate("localStorage.setItem('arg_timer_end_case-001', String(Date.now() - 1000))")
        page.reload(wait_until="networkidle")
        click("ПРОДЛИТЬ НА 20 МИНУТ")
        page.wait_for_timeout(1250)
        expect(button("ПРОДЛИТЬ НА 20 МИНУТ")).to_have_count(0)
    print("archive → room", width, account)
    click("КАРТА")
    expect(page.get_by_label("Бар The Lantern")).to_have_count(0)
    expect(page.get_by_label("Квартира Мэгги")).to_have_count(0)
    expect(page.get_by_label("Таксофон у старой автобусной станции")).to_have_count(0)
    close()
    click("ТЕРМИНАЛ")
    search("чёрная ткань")
    expect(button("Итоговый отчёт")).to_have_count(0)
    expect(page.get_by_text("Кто из опрошенных", exact=False)).to_have_count(0)
    close()
    # Names must not count as opening the journal or interviewing anyone.
    portraits = page.locator('#dossier button[aria-label^="Досье ·"]')
    expect(portraits).to_have_count(2)
    click("Дневник")
    expect(page.locator("#dossier")).not_to_contain_text("Томас")
    click("Люди")
    expect(button("Клара Вэнс")).to_be_visible()
    click("Джулия Ривз")
    expect(page.locator("#dossier .person h2")).to_have_text("Джулия Ривз")
    page.keyboard.press("Escape")
    expect(button("Люди")).to_have_attribute("aria-expanded", "false")
    for name in ["Вэйл", "ВЕЙЛ", "Томас Вэйл", "Вэйл Томас"]:
        tag(name)
        expect(portraits).to_have_count(3)
        expect(page.locator("#dossier .person h2")).to_have_text("Томас Вэйл")
        expect(page.locator("#case-viewer h2")).to_have_text("Рапорт патрульного")
    click("ДОПРОСЫ")
    expect(button("Допрос: Томас Вэйл")).to_have_count(0)
    expect(page.get_by_role("dialog")).not_to_contain_text("Мэгги")
    expect(button("Опрос: Эдвард Рид (портье)")).to_have_count(0)
    page.keyboard.press("Escape")
    for name in ["Мэгги", "Мэгги Брикс", "Брукс", "Мэгги Брукс"]:
        tag(name)
        expect(portraits).to_have_count(3)
    click("ТЕЛЕФОН")
    expect(page.get_by_role("dialog")).not_to_contain_text("Мэгги")
    expect(page.get_by_role("dialog")).not_to_contain_text("21:10")
    question("00:31")
    expect(page.locator("#case-viewer article")).to_contain_text("без ответа")
    expect(portraits).to_have_count(3)
    click("К звонкам")
    click("Выписка АТС")
    expect(page.locator("#case-viewer h2")).to_contain_text("Детализация")
    if width < 741:
        click("Материалы")
    click("Звонки")
    question("00:31")
    tag("P09")
    check_width()
    page.get_by_title("Осмотреть: Дальний конец коридора").click()
    expect(page.get_by_text("Это утреннее фото", exact=False)).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.get_by_text("Это утреннее фото", exact=False)).to_have_count(0)
    click("Осмотреть")
    expect(page.get_by_role("dialog", name="Полный осмотр")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog", name="Полный осмотр")).to_have_count(0)
    expect(button("Закрыть фотографию")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#case-viewer h2")).to_contain_text("00:31")
    tag("Pinecrest")
    page.get_by_title("Осмотреть: Зеркало").click()
    page.keyboard.press("Escape")
    expect(page.get_by_title("Осмотреть: Зеркало")).to_be_visible()
    click("Сравнить")
    expect(page.get_by_role("dialog", name="Сравнение материалов")).to_be_visible()
    page.get_by_label("Снимок 2", exact=True).select_option("P09")
    expect(page.locator(".compare-pair img").last).to_have_attribute("src", re.compile("corridor_second_floor"))
    page.get_by_role("button", name="Увеличить", exact=True).first.click()
    expect(page.locator(".zoom-bar").first).to_contain_text("150%")
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_have_count(0)
    # The close-up must not overwrite the call record underneath the gallery.
    page.keyboard.press("Escape")
    expect(page.locator("#case-viewer h2")).to_contain_text("00:31")
    page.keyboard.press("Escape")
    expect(page.locator("#case-viewer h2")).to_have_text("Рапорт патрульного")
    tag("D05")
    tag("P01")
    page.get_by_title("Осмотреть: Тумбочка").click()
    click("Подсказка")
    page.keyboard.press("Escape")
    expect(page.locator("#case-viewer h2")).to_contain_text("Часы")
    # Pressing Escape with focus on the search field must also work.
    page.get_by_placeholder("Поиск по делу").focus()
    page.keyboard.down("Escape")
    page.keyboard.down("Escape")
    page.keyboard.up("Escape")
    expect(page.get_by_title("Осмотреть: Зеркало")).to_be_visible()
    click("Закрыть фотографию")
    expect(page.locator("#case-viewer h2")).to_contain_text("Детализация")
    click("Закрыть материал")
    expect(page.locator("#case-viewer h2")).to_have_text("Рапорт патрульного")
    tag("MAP-01")
    page.locator("#case-viewer").get_by_role("button", name="Осмотреть место").click()
    click("ТЕЛЕФОН")
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_have_count(0)
    expect(button("Вернуться к карте")).to_be_visible()
    page.keyboard.press("Escape")
    expect(button("Вернуться к карте")).to_have_count(0)
    page.keyboard.press("Escape")
    expect(page.locator("#case-viewer h2")).to_have_text("Рапорт патрульного")
    print("Escape, held keys and nested views passed")
    check_width()
    click("ТЕРМИНАЛ")
    expect(page.get_by_role("dialog")).not_to_contain_text("Мэгги")
    close()
    if width == 390:
        # The earlier lead can also come from the festival.
        click("КАРТА")
        page.get_by_label("Фестиваль Riverside").click()
        click("Осмотреть место")
        page.keyboard.press("Escape")
    else:
        tag("опись")
        expect(page.locator("#case-viewer article")).to_contain_text("после девяти")
        click("К звонкам")
        expect(page.get_by_role("dialog")).not_to_contain_text("21:10")
        click("Найти таксофон на карте")
    page.get_by_label("Таксофон у старой автобусной станции").click()
    click("Осмотреть место")
    question("Изучить: Выписка по таксофону")
    expect(page.locator("#case-viewer article")).not_to_contain_text("Брукс")
    tag("Мэгги Брукс")
    expect(portraits).to_have_count(3)
    click("К звонкам")
    if width == 390:
        expect(button("Набрать 382-91-04")).to_have_count(0)
        page.get_by_role("dialog").get_by_text("Открыть опись вещей").click()
        click("К звонкам")
    expect(page.get_by_role("dialog")).not_to_contain_text("Мэгги")
    check_width()
    question("20:54")
    expect(page.get_by_role("dialog")).to_contain_text("до девяти")
    question("21:18")
    expect(page.get_by_role("dialog")).to_contain_text("другие последние цифры")
    expect(button("Набрать 382-91-04")).to_have_count(0)
    question("21:10")
    expect(portraits).to_have_count(3)
    click("Набрать 382-91-04")
    expect(page.get_by_role("dialog")).to_contain_text("Алло?")
    expect(portraits).to_have_count(4)
    check_width()
    question("вы говорили с Кларой")
    click("Обсудить материал")
    page.get_by_role("button").filter(has_text="Опись личных вещей").last.click()
    click("Обсудить по телефону")
    question("Я прочитал вам всю опись")
    close()
    click("ТЕЛЕФОН")
    question("Позвонить Мэгги")
    expect(page.get_by_role("log")).to_contain_text("Тонкое серебряное кольцо")
    page.keyboard.press("Escape")
    expect(page.get_by_role("dialog")).to_have_count(0)
    print("phone, conditional witness and transcript passed")
    tag("опись")
    tag("D02")
    click("ТЕРМИНАЛ")
    for prompt, wrong, correct in [
        ("Какой предмет Клары", "не кольцо", "Серебряное кольцо."),
        ("Что в номере", "не ткань", "Черная ткань на зеркале"),
    ]:
        answer = page.get_by_placeholder("Ваш ответ").and_(page.get_by_label(re.compile(prompt)))
        submit(answer, wrong)
        expect(answer).to_be_visible()
        submit(answer, correct)
        expect(answer).to_have_count(0)
    close()
    click("Дневник")
    page.locator("textarea").fill("Проверить запись в журнале")
    click("Дневник")
    def pick(name):
        page.get_by_role("dialog").get_by_role("button", name=name, exact=True).click()

    page.locator("#synthesis").click()
    pick("Макро-фото: Зеркало")
    page.keyboard.press("Escape")
    expect(page.locator("#synthesis")).to_contain_text("1/3")
    page.locator("#synthesis").click()
    pick("Макро-фото: Часы Клары")
    pick("Рапорт патрульного")
    expect(button("ПРОВЕРИТЬ СВЯЗЬ")).to_be_disabled()
    expect(page.get_by_role("dialog")).to_contain_text("Подтверждено 2 из 3")
    expect(page.get_by_role("dialog")).to_contain_text("Эта улика не отвечает")
    expect(button("ОТКРЫТЬ АРХИВ")).to_have_count(0)
    page.keyboard.press("Escape")
    page.locator("#synthesis").click()
    pick("Опись личных вещей")
    expect(page.get_by_role("dialog")).to_contain_text("Подтверждено 3 из 3")
    click("ПРОВЕРИТЬ СВЯЗЬ")
    click("ОТКРЫТЬ АРХИВ")
    search("часы 1")
    expect(page.get_by_text("ЧАСЫ 1", exact=True)).to_be_visible()
    check_width()
    search("часы 2")
    expect(page.get_by_text("ЧАСЫ 2", exact=True)).to_be_visible()
    expect(button("Итоговый отчёт")).to_have_count(0)
    close()
    print("hotspots, synthesis and archive passed")
    if account:
        assert "archive_hit_C204" in server()["solvedQuestions"]
        page.evaluate("localStorage.clear()")
    page.reload(wait_until="networkidle")
    expect(page.locator("textarea")).to_have_value("Проверить запись в журнале")
    expect(portraits).to_have_count(4)
    click("ТЕЛЕФОН")
    question("Позвонить Мэгги")
    expect(page.get_by_role("log")).to_contain_text("Тонкое серебряное кольцо")
    close()
    expect(button("ОТКРЫТЬ АРХИВ")).to_be_visible()
    tag("журнал")
    click("ДОПРОСЫ")
    click("Опрос: Эдвард Рид (портье)")
    click("Предъявить улику свидетелю")
    page.keyboard.press("Escape")
    click("Предъявить улику свидетелю")
    page.get_by_role("button").filter(has_text="Журнал регистрации Pinecrest").last.click()
    click("Предъявить свидетелю")
    question("вписана другой ручкой")
    question("Мне нужна правда")
    click("Допрос: Томас Вэйл")
    expect(page.get_by_role("button").filter(has_text="Журнал Pinecrest:")).to_have_count(0)
    question("Как прошёл ваш вечер")
    close()
    click("КАРТА")
    check_width()
    page.get_by_label("Бар The Lantern").click()
    click("Осмотреть место")
    question("Изучить: Чек и записка бармена")
    print("interviews, map and save passed")
    click("ДОПРОСЫ")
    click("Допрос: Томас Вэйл")
    question("Бармен говорит")
    close()
    click("ТЕРМИНАЛ")
    field = page.get_by_placeholder("Ваш ответ").first
    submit(field, "никто кроме Лео")
    expect(button("Итоговый отчёт")).to_have_count(0)
    submit(field, "Никто.")
    expect(page.locator(".case-progress progress")).to_have_attribute("value", "95")
    expect(button("Итоговый отчёт")).to_be_visible()
    question("Открыть: Финальное аналитическое заключение")
    expect(page.get_by_text("СВОДКА ПО ХРОНОЛОГИИ", exact=False).first).to_be_visible()
    click("ТЕРМИНАЛ")
    click("Итоговый отчёт")
    fields = page.locator(".report input")
    expect(fields).to_have_count(4)
    expect(page.locator("#materials")).not_to_contain_text("Итоговый отчёт ОВР")
    expect(page.locator("#materials")).not_to_contain_text("Заметка Келлера")
    for i, value in enumerate(["удушение","кольцо","3 2 1","нет"]):
        fields.nth(i).fill(value)
    click("Сдать отчёт")
    expect(page.locator('.report [aria-invalid="true"]')).to_have_count(1)
    click("Карточка A-118")
    expect(page.locator("#case-viewer article")).to_contain_text("Мелисса")
    page.reload(wait_until="networkidle")
    click("Итоговый отчёт")
    expect(fields.first).to_have_value("удушение")
    fields.nth(2).fill("1 → 2 → 3")
    click("Сдать отчёт")
    expect(page.get_by_text("Возвращение",exact=True)).to_be_visible()
    click("Дальше")
    click("Дальше")
    click("К итогам")
    expect(page.get_by_text("Демо пройдено",exact=True)).to_be_visible()
    expect(page.locator(".finale")).to_contain_text("100%")
    click("К материалам дела")
    expect(page.locator("#materials")).to_contain_text("Итоговый отчёт ОВР")
    click("Итоги")
    if account:
        saved = server()
        assert saved["progress"] == 100 and saved["completedAt"]
    click("Вернуться в архив")
    expect(page.get_by_text(re.compile("^ПРОЙДЕНО( \\(DEV\\))?$")).first).to_be_visible()
    page.locator('a[href="/cases/001"]').first.click()
    page.once("dialog",lambda d:d.accept())
    click("Начать заново")
    expect(page.locator("textarea")).to_have_value("")
    expect(portraits).to_have_count(2)
    expect(button("ОТКРЫТЬ АРХИВ")).to_have_count(0)
    if account:
        saved = server()
        assert saved["progress"] < 100 and not saved["completedAt"]
    assert not errors, errors
    if account:
        with page.expect_response(lambda r: r.url.endswith("/api/progress") and r.request.method == "POST"
                                  and "Только в первом профиле" in (r.request.post_data or "")) as save:
            page.locator("textarea").fill("Только в первом профиле")
        assert save.value.ok
        assert server()["notes"][0]["text"] == "Только в первом профиле"
        login()
        page.reload(wait_until="networkidle")
        expect(page.locator("textarea")).to_have_value("")
    assert not errors, errors
    print("ending and reset passed")
    context.close()


def guest_privacy(browser):
    page = browser.new_page()
    page.goto(URL, wait_until="networkidle")
    expect(page.get_by_text("Вход в архив", exact=True)).to_have_count(0)
    for route, payload in [
        ("auth/request-code", {"email": "test@example.test", "consent": True, "consentVersion":"account-2026-12-26-v1"}),
        ("auth/verify-code", {"email":"test@example.test", "code":"123456"}),
        ("payments", {"caseId":"002"}), ("payments", {"caseId":"003"}),
    ]:
        response = page.request.post(URL + "/api/" + route, data=payload)
        assert response.status == 403 and "devCode" not in response.json(), route
    assert page.request.post(URL + "/api/payments/fake/mock", data={"action":"succeed"}).status == 404
    assert page.context.cookies() == []
    page.goto(URL + "/city", wait_until="networkidle")
    expect(page.get_by_label("Квартира Мэгги")).to_have_count(0)
    expect(page.get_by_label("Жилой квартал")).to_be_visible()
    page.goto(URL + "/privacy", wait_until="networkidle")
    page.evaluate("""() => {
      localStorage.setItem("arg_case_state_case-001", "guest")
      localStorage.setItem("arg_case_state_case-001_user_1", "existing")
    }""")
    page.on("dialog", lambda d: d.accept())
    page.get_by_role("button", name="Удалить гостевые данные дела").click()
    assert page.evaluate('localStorage.getItem("arg_case_state_case-001")') is None
    assert page.evaluate('localStorage.getItem("arg_case_state_case-001_user_1")') == "existing"
    page.close()
    print("guest privacy and closed sales passed")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = (pw.webkit.launch() if os.getenv("TEST_WEBKIT") == "1"
                   else pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH")))
        check_gallery(browser)
        for width in [1440, 390, 320]:
            check_map_and_synthesis(browser, width)
            check_first_steps(browser, width)
        run(browser, 1440)
        run(browser, 390)
        if os.getenv("TEST_LOCAL_LOGIN") == "1":
            run(browser, 1280, account=True)
        else:
            guest_privacy(browser)
        browser.close()
