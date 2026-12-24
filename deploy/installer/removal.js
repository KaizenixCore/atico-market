const el = id => document.getElementById(id)
let token = location.hash.slice(1)
try {
  if (token) {
    sessionStorage.setItem("atico-removal", token)
    history.replaceState(null, "", location.pathname)
  } else token = sessionStorage.getItem("atico-removal") || ""
} catch {}
let plan, timer

async function request(endpoint, body) {
  const response = await fetch("/api/" + endpoint, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", "X-Atico-Session": token },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "ارتباط با پاک‌کننده برقرار نشد.")
  return data
}

function showError(message) {
  el("error").hidden = !message
  el("error").textContent = message || ""
}

function putItem(title, detail) {
  const item = document.createElement("li")
  const label = document.createElement("span")
  label.className = "item-label"
  label.textContent = title
  const value = document.createElement("code")
  value.textContent = detail
  item.append(label, value)
  el("items").append(item)
}

function render(status) {
  if (!plan) {
    plan = status.plan
    el("subtitle").textContent = plan.store
    putItem("پوشهٔ نصب و سرویس‌های آن", plan.root)
    putItem("دیتابیس و کاربر فروشگاه", plan.dbName + " / " + plan.dbUser)
    if (plan.config) putItem("مسیر اختصاصی nginx", plan.config)
    if (plan.certificate) putItem("گواهی اختصاصی TLS", plan.certificate)
    el("confirm-db").textContent = plan.dbName
    el("inventory").hidden = false
  }
  el("removal-actions").hidden = status.running || !!status.result?.ok
  el("progress").hidden = !status.running && !status.result
  if (el("progress").hidden) return

  const labels = { running: "در حال اجرا", done: "انجام شد", failed: "ناموفق", pending: "در انتظار" }
  el("steps").replaceChildren(...Object.entries(status.labels).map(([key, title]) => {
    const step = status.steps[key] || { status: "pending" }
    const item = document.createElement("li")
    item.className = step.status
    const name = document.createElement("strong")
    name.textContent = title
    const label = document.createElement("div")
    label.className = "status"
    label.textContent = labels[step.status]
    item.append(name, label)
    if (step.detail) {
      const detail = document.createElement("span")
      detail.className = "detail"
      detail.textContent = step.detail
      item.append(detail)
    }
    return item
  }))
  el("result").className = status.result?.ok ? "success" : ""
  el("result").textContent = status.result?.ok ? "پاک‌سازی فروشگاه کامل شد." : status.result?.error || "پاک‌سازی در حال اجراست."
  el("finish").hidden = !status.result?.ok
}

async function refresh(retry = false) {
  try {
    const status = await request("removal")
    showError("")
    render(status)
    if (status.running) timer = setTimeout(() => refresh(true), 650)
  } catch (error) {
    showError(error.message)
    if (retry) timer = setTimeout(() => refresh(true), 1200)
  }
}

const dialog = el("confirm-dialog")
const start = el("start")
start.addEventListener("click", () => { if (plan) dialog.showModal() })
el("cancel").addEventListener("click", () => dialog.close())
el("confirm").addEventListener("click", async () => {
  if (!dialog.open || start.disabled) return
  start.disabled = true
  dialog.close()
  clearTimeout(timer)
  try {
    await request("removal", { confirmation: plan.confirmation })
    await refresh(true)
  } catch (error) {
    showError(error.message)
  } finally {
    start.disabled = false
  }
})
el("finish").addEventListener("click", async () => {
  try {
    await request("finish", {})
    el("finish").hidden = true
    el("result").textContent = "پاک‌کننده بسته شد."
  } catch (error) { showError(error.message) }
})
refresh()
