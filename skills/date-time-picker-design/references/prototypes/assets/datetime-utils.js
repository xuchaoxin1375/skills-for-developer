(function (global) {
  "use strict";

  var WEEK_CHARS = ["日", "一", "二", "三", "四", "五", "六"];

  function pad(value) {
    return String(value).padStart(2, "0");
  }

  function key(date) {
    return (
      date.getFullYear() +
      "-" +
      pad(date.getMonth() + 1) +
      "-" +
      pad(date.getDate())
    );
  }

  function fromKey(value) {
    var parts = String(value).split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function hm(date) {
    return pad(date.getHours()) + ":" + pad(date.getMinutes());
  }

  function startOfDay(date) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  function sameDay(a, b) {
    return (
      !!a &&
      !!b &&
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate()
    );
  }

  function addDays(date, count) {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate() + count,
      date.getHours(),
      date.getMinutes()
    );
  }

  function addMonths(date, count) {
    return new Date(
      date.getFullYear(),
      date.getMonth() + count,
      1,
      date.getHours(),
      date.getMinutes()
    );
  }

  function beforeDay(a, b) {
    return startOfDay(a).getTime() < startOfDay(b).getTime();
  }

  function monthMatrix(year, month, weekStartsOn) {
    var first = new Date(year, month, 1);
    var start = weekStartsOn === 0 ? 0 : 1;
    var offset = (first.getDay() - start + 7) % 7;
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var weeks = Math.ceil((offset + daysInMonth) / 7);
    var cursor = new Date(year, month, 1 - offset);
    var days = [];
    for (var i = 0; i < weeks * 7; i += 1) {
      days.push(
        new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + i)
      );
    }
    return days;
  }

  function cnDate(date) {
    return (
      date.getFullYear() +
      "年" +
      (date.getMonth() + 1) +
      "月" +
      date.getDate() +
      "日 周" +
      WEEK_CHARS[date.getDay()]
    );
  }

  function shortDate(date) {
    return date.getMonth() + 1 + "月" + date.getDate() + "日";
  }

  function weekday(date) {
    return "周" + WEEK_CHARS[date.getDay()];
  }

  function monthLabel(date) {
    return date.getFullYear() + "年" + (date.getMonth() + 1) + "月";
  }

  function rangeLabel(start, end) {
    if (!start && !end) return "选择时间范围";
    if (start && !end) return shortDate(start) + " " + hm(start) + " – 选择结束";
    if (!start && end) return "选择开始 – " + shortDate(end) + " " + hm(end);
    if (sameDay(start, end)) {
      return shortDate(start) + " " + hm(start) + " – " + hm(end);
    }
    return (
      shortDate(start) +
      " " +
      hm(start) +
      " – " +
      shortDate(end) +
      " " +
      hm(end)
    );
  }

  function rangeKeyLabel(start, end) {
    if (!start || !end) return "选择时间范围";
    return key(start) + " " + hm(start) + " → " + key(end) + " " + hm(end);
  }

  function trapFocus(panel, event) {
    if (event.key !== "Tab") return;
    var focusables = Array.prototype.slice
      .call(
        panel.querySelectorAll(
          "button, input, select, textarea, a[href], [tabindex]"
        )
      )
      .filter(function (el) {
        return !el.disabled && el.tabIndex >= 0 && el.offsetParent !== null;
      });
    if (!focusables.length) return;
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function bindDayKeys(grid, onMove) {
    grid.addEventListener("keydown", function (event) {
      var button = event.target.closest("button[data-date]");
      if (!button) return;
      var date = fromKey(button.dataset.date);
      var next = null;
      var weekIndex = (date.getDay() + 6) % 7;

      if (event.key === "ArrowLeft") next = addDays(date, -1);
      else if (event.key === "ArrowRight") next = addDays(date, 1);
      else if (event.key === "ArrowUp") next = addDays(date, -7);
      else if (event.key === "ArrowDown") next = addDays(date, 7);
      else if (event.key === "Home") next = addDays(date, -weekIndex);
      else if (event.key === "End") next = addDays(date, 6 - weekIndex);
      else if (event.key === "PageUp") {
        next = new Date(date.getFullYear(), date.getMonth() - 1, date.getDate());
      } else if (event.key === "PageDown") {
        next = new Date(date.getFullYear(), date.getMonth() + 1, date.getDate());
      } else {
        return;
      }

      event.preventDefault();
      onMove(next);
    });
  }

  function setRoving(root, date) {
    var buttons = root.querySelectorAll("button[data-date]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.tabIndex = -1;
    });
    var target = date
      ? root.querySelector('button[data-date="' + key(date) + '"]')
      : null;
    if (target && !target.disabled) {
      target.tabIndex = 0;
      return target;
    }
    var fallback = Array.prototype.find.call(buttons, function (button) {
      return !button.disabled;
    });
    if (fallback) fallback.tabIndex = 0;
    return fallback || null;
  }

  function focusDate(root, date) {
    var target = setRoving(root, date);
    if (target) target.focus();
  }

  function centerTimeOption(list) {
    var selected = list.querySelector(".is-selected");
    if (!selected) return;
    var listRect = list.getBoundingClientRect();
    var selectedTop =
      selected.getBoundingClientRect().top - listRect.top + list.scrollTop;
    list.scrollTop = Math.max(
      0,
      selectedTop - list.clientHeight / 2 + selected.offsetHeight / 2
    );
  }

  function parseTime(value) {
    var match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(value));
    if (!match) return null;
    return {
      hours: Number(match[1]),
      minutes: Number(match[2]),
      seconds: Number(match[3] || 0)
    };
  }

  function withTime(date, hours, minutes, seconds) {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate(),
      hours,
      minutes,
      seconds || 0
    );
  }

  function clone(date) {
    return date ? new Date(date.getTime()) : null;
  }

  global.DT = {
    WEEK_CHARS: WEEK_CHARS,
    pad: pad,
    key: key,
    fromKey: fromKey,
    hm: hm,
    startOfDay: startOfDay,
    sameDay: sameDay,
    addDays: addDays,
    addMonths: addMonths,
    beforeDay: beforeDay,
    monthMatrix: monthMatrix,
    cnDate: cnDate,
    shortDate: shortDate,
    weekday: weekday,
    monthLabel: monthLabel,
    rangeLabel: rangeLabel,
    rangeKeyLabel: rangeKeyLabel,
    trapFocus: trapFocus,
    bindDayKeys: bindDayKeys,
    setRoving: setRoving,
    focusDate: focusDate,
    centerTimeOption: centerTimeOption,
    parseTime: parseTime,
    withTime: withTime,
    clone: clone
  };
})(window);
