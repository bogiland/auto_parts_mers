"use client";
// Клиентский компонент: кнопка вызывает печать браузера (window.print), на сервере её нет.

export function PrintButton() {
  return <button className="admin-button" data-print onClick={() => window.print()} type="button">Печать</button>;
}
