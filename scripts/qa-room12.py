"""Run against a local Next.js server. Requires Python Playwright and Chromium."""
import os
import re
from playwright.sync_api import sync_playwright, expect

URL = "http://127.0.0.1:3000"


def run(browser, width, account=False):
    context = browser.new_context(viewport={"width": width, "height": 900})
    page = context.new_page()
    page.set_default_timeout(5000)
    errors = []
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
        submit(page.get_by_placeholder("ВВЕДИТЕ ТЕГ"), value)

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
        page.evaluate("""async email => {
          const post = (action, data) => fetch('/api/auth/' + action, {
            method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
          });
          const {devCode} = await (await post('request-code', {email, consent:true})).json();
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
    expect(page.get_by_placeholder("ВВЕДИТЕ ТЕГ")).to_be_visible()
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
    close()
    click("ТЕРМИНАЛ")
    search("чёрная ткань")
    expect(page.get_by_text("ЗАВЕРШИТЬ РАССЛЕДОВАНИЕ")).to_have_count(0)
    expect(page.get_by_text("Кто из опрошенных", exact=False)).to_have_count(0)
    close()
    tag("Pinecrest")
    page.get_by_title("Осмотреть: Зеркало").click()
    question("Общий вид номера 12")
    page.get_by_title("Осмотреть: Тумбочка").click()
    check_width()
    tag("опись")
    page.locator("textarea").fill("Проверить запись в журнале")
    for index, value in enumerate(["P02", "P03", "D01"]):
        page.locator("select").nth(index).select_option(value)
    click("ПРОВЕРИТЬ СВЯЗЬ")
    expect(button("ОТКРЫТЬ АРХИВ")).to_have_count(0)
    page.locator("select").last.select_option("D03")
    click("ПРОВЕРИТЬ СВЯЗЬ")
    click("ОТКРЫТЬ АРХИВ")
    search("часы 1")
    expect(page.get_by_text("SEARCH: ЧАСЫ 1", exact=True)).to_be_visible()
    check_width()
    search("часы 2")
    expect(page.get_by_text("SEARCH: ЧАСЫ 2", exact=True)).to_be_visible()
    expect(button("ЗАВЕРШИТЬ РАССЛЕДОВАНИЕ")).to_have_count(0)
    close()
    print("hotspots, synthesis and archive passed")
    if account:
        assert "archive_hit_C204" in server()["solvedQuestions"]
        page.evaluate("localStorage.clear()")
    page.reload(wait_until="networkidle")
    expect(page.locator("textarea")).to_have_value("Проверить запись в журнале")
    expect(page.locator("select").last).to_have_value("D03")
    tag("журнал")
    click("ДОПРОСЫ")
    click("Опрос: Эдвард Рид (портье)")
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
    field = page.get_by_placeholder("Введите ответ или название...").first
    submit(field, "никто кроме Лео")
    expect(button("ЗАВЕРШИТЬ РАССЛЕДОВАНИЕ")).to_have_count(0)
    submit(field, "Никто.")
    expect(button("ЗАВЕРШИТЬ РАССЛЕДОВАНИЕ")).to_be_visible()
    question("Открыть: Финальное аналитическое заключение")
    expect(page.get_by_text("СВОДКА ПО ХРОНОЛОГИИ", exact=False).first).to_be_visible()
    click("ТЕРМИНАЛ")
    click("ЗАВЕРШИТЬ РАССЛЕДОВАНИЕ")
    question("Нажмите для мгновенного вывода")
    expect(page.get_by_text("Личность исполнителя", exact=False).first).to_be_visible()
    if account:
        saved = server()
        assert saved["progress"] == 100 and saved["completedAt"]
    click("ГЛАВНОЕ МЕНЮ")
    expect(page.get_by_text(re.compile("^ПРОЙДЕНО( \\(DEV\\))?$")).first).to_be_visible()
    page.locator('a[href="/cases/001"]').first.click()
    click("ПЕРЕЗАПУСТИТЬ ДЕЛО ЗАНОВО")
    expect(page.locator("textarea")).to_have_value("")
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
    print("ending and reset passed")
    context.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        run(browser, 1440)
        run(browser, 390)
        if os.getenv("TEST_LOCAL_LOGIN") == "1":
            run(browser, 1280, account=True)
        browser.close()
