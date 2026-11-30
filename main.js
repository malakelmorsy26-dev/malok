"use strict";

/* ==========================================================
   ١) القواعد الأكاديمية
   كل رقم يؤثر على الحساب موجود هنا فقط. لو اختلفت قواعد التكليف
   عن هذه القيم، يكفي تعديل هذا الكائن ولا حاجة لتغيير بقية الكود.
   ========================================================== */
const CONFIG = {
  subjects: ["البرمجة", "قواعد البيانات", "الشبكات", "الرياضيات", "اللغة الإنجليزية"],
  maxGrade: 100,
  passMark: 50,          // أقل درجة للنجاح في المادة
  mercyPool: 5,          // أقصى مجموع درجات رأفة للطالب
  totalSessions: 40,     // عدد حصص الفصل
  minAttendance: 75,     // أقل نسبة حضور (%) وإلا يُحرم الطالب
  gradeLevels: [         // من الأعلى إلى الأقل
    { min: 85, label: "ممتاز" },
    { min: 75, label: "جيد جداً" },
    { min: 65, label: "جيد" },
    { min: 50, label: "مقبول" }
  ],
  storageKey: "results-management-students"
};

const STATUS_LABELS = {
  pass: "ناجح",
  mercy: "ناجح بالرأفة",
  fail: "راسب",
  barred: "محروم"
};

/* ==========================================================
   ٢) الفئات (Classes)
   ========================================================== */

// خطأ تحقق يعرف أي حقل سبّبه، لنعرض الرسالة تحت الحقل الصحيح
class ValidationError extends Error {
  constructor(field, message) {
    super(message);
    this.name = "ValidationError";
    this.field = field;
  }
}

class Student {
  // خصائص خاصة (Encapsulation): لا يمكن تغييرها إلا عبر الـ setters التي تتحقق من القيم
  #id;
  #name;
  #grades;
  #attendedSessions;

  constructor(id, name, grades, attendedSessions) {
    this.id = id;
    this.name = name;
    this.grades = grades;
    this.attendedSessions = attendedSessions;
  }

  get id() {
    return this.#id;
  }
  set id(value) {
    const text = String(value).trim();
    if (!/^\d{5,10}$/.test(text)) {
      throw new ValidationError("id", "رقم الطالب يجب أن يتكون من 5 إلى 10 أرقام.");
    }
    this.#id = text;
  }

  get name() {
    return this.#name;
  }
  set name(value) {
    const text = String(value).trim().replace(/\s+/g, " ");
    if (text.length < 3) {
      throw new ValidationError("name", "اسم الطالب يجب ألا يقل عن 3 أحرف.");
    }
    if (!/^[\p{L}\p{M}\s'.-]+$/u.test(text)) {
      throw new ValidationError("name", "الاسم يقبل الحروف فقط، بدون أرقام أو رموز.");
    }
    this.#name = text;
  }

  get grades() {
    return [...this.#grades]; // نسخة حتى لا يعدّل أحد المصفوفة الداخلية
  }
  set grades(values) {
    if (!Array.isArray(values) || values.length !== CONFIG.subjects.length) {
      throw new ValidationError("grade-0", "يجب إدخال درجة لكل مادة.");
    }
    this.#grades = values.map((value, index) => {
      const subject = CONFIG.subjects[index];
      const text = String(value).trim();
      if (text === "") {
        throw new ValidationError(`grade-${index}`, `أدخل درجة مادة ${subject}.`);
      }
      if (!/^\d+$/.test(text) || Number(text) > CONFIG.maxGrade) {
        throw new ValidationError(
          `grade-${index}`,
          `درجة ${subject} يجب أن تكون رقماً صحيحاً من 0 إلى ${CONFIG.maxGrade}.`
        );
      }
      return Number(text);
    });
  }

  get attendedSessions() {
    return this.#attendedSessions;
  }
  set attendedSessions(value) {
    const text = String(value).trim();
    if (text === "") {
      throw new ValidationError("attended", "أدخل عدد الحصص التي حضرها الطالب.");
    }
    if (!/^\d+$/.test(text) || Number(text) > CONFIG.totalSessions) {
      throw new ValidationError(
        "attended",
        `عدد الحصص يجب أن يكون رقماً صحيحاً من 0 إلى ${CONFIG.totalSessions}.`
      );
    }
    this.#attendedSessions = Number(text);
  }

  // --- الحسابات: تُحسب عند الطلب من القيم الخاصة، فلا تتعارض مع بعضها ---

  get attendancePercent() {
    return (this.#attendedSessions * 100) / CONFIG.totalSessions;
  }

  get isBarred() {
    return this.attendancePercent < CONFIG.minAttendance;
  }

  get rawAverage() {
    return this.#grades.reduce((sum, grade) => sum + grade, 0) / this.#grades.length;
  }

  // الرأفة: لو كان مجموع النقص في المواد الراسبة ضمن الحد المسموح، تُرفع كل مادة
  // راسبة إلى درجة النجاح. غير ذلك لا تُضاف أي رأفة (لن تنقذ الطالب). المحروم لا رأفة له.
  get mercyMarks() {
    const shortfalls = this.#grades.map((grade) => Math.max(0, CONFIG.passMark - grade));
    const totalShortfall = shortfalls.reduce((sum, gap) => sum + gap, 0);
    const mercyApplies = !this.isBarred && totalShortfall > 0 && totalShortfall <= CONFIG.mercyPool;
    return mercyApplies ? shortfalls : shortfalls.map(() => 0);
  }

  get finalGrades() {
    const mercy = this.mercyMarks;
    return this.#grades.map((grade, index) => grade + mercy[index]);
  }

  get finalAverage() {
    return this.finalGrades.reduce((sum, grade) => sum + grade, 0) / this.#grades.length;
  }

  get status() {
    if (this.isBarred) return "barred";
    if (this.finalGrades.some((grade) => grade < CONFIG.passMark)) return "fail";
    return this.mercyMarks.some((mark) => mark > 0) ? "mercy" : "pass";
  }

  // التقدير يُحسب من المعدل النهائي للناجحين فقط
  get level() {
    if (this.status === "barred") return null;
    if (this.status === "fail") return "راسب";
    return CONFIG.gradeLevels.find((level) => this.finalAverage >= level.min).label;
  }

  toJSON() {
    return {
      id: this.#id,
      name: this.#name,
      grades: this.#grades,
      attendedSessions: this.#attendedSessions
    };
  }
}

class StudentRegistry {
  #students = [];

  constructor() {
    this.#load();
  }

  get all() {
    return [...this.#students];
  }

  find(id) {
    return this.#students.find((student) => student.id === id);
  }

  add(student) {
    if (this.find(student.id)) {
      throw new ValidationError("id", "رقم الطالب مسجل مسبقاً.");
    }
    this.#students.push(student);
    this.#save();
  }

  update(oldId, updatedStudent) {
    const index = this.#students.findIndex((student) => student.id === oldId);
    if (index === -1) {
      throw new Error("الطالب غير موجود في السجل.");
    }
    const idTaken = updatedStudent.id !== oldId && this.find(updatedStudent.id);
    if (idTaken) {
      throw new ValidationError("id", "رقم الطالب مسجل مسبقاً.");
    }
    this.#students[index] = updatedStudent;
    this.#save();
  }

  remove(id) {
    this.#students = this.#students.filter((student) => student.id !== id);
    this.#save();
  }

  // بحث + تصفية بالحالة + ترتيب
  search({ text = "", status = "all", sortBy = "name" }) {
    const query = normalizeArabic(text);
    const matches = this.#students.filter((student) => {
      const matchesStatus = status === "all" || student.status === status;
      const matchesText =
        query === "" || normalizeArabic(student.name).includes(query) || student.id.includes(query);
      return matchesStatus && matchesText;
    });

    const sorters = {
      name: (a, b) => a.name.localeCompare(b.name, "ar"),
      average: (a, b) => b.finalAverage - a.finalAverage,
      id: (a, b) => a.id.localeCompare(b.id)
    };
    return matches.sort(sorters[sortBy]);
  }

  // إحصائيات الفصل (كلها بعد احتساب الرأفة). ترجع null لو السجل فارغ.
  statistics() {
    const students = this.#students;
    const count = students.length;
    if (count === 0) return null;

    const byStatus = students.reduce(
      (totals, student) => {
        totals[student.status]++;
        return totals;
      },
      { pass: 0, mercy: 0, fail: 0, barred: 0 }
    );
    const sumOf = (values) => values.reduce((sum, value) => sum + value, 0);
    const ranked = [...students].sort((a, b) => b.finalAverage - a.finalAverage);

    return {
      count,
      byStatus,
      average: sumOf(students.map((student) => student.finalAverage)) / count,
      attendanceAverage: sumOf(students.map((student) => student.attendancePercent)) / count,
      passRate: ((byStatus.pass + byStatus.mercy) * 100) / count,
      ranked,
      highest: ranked[0],
      lowest: ranked[count - 1],
      subjectAverages: CONFIG.subjects.map((name, index) => ({
        name,
        average: sumOf(students.map((student) => student.finalGrades[index])) / count
      }))
    };
  }

  #load() {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG.storageKey) || "[]");
      this.#students = saved.map(
        (item) => new Student(item.id, item.name, item.grades, item.attendedSessions)
      );
    } catch (error) {
      console.warn("تعذّر قراءة البيانات المحفوظة، سيبدأ السجل فارغاً.", error);
      this.#students = [];
    }
  }

  #save() {
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify(this.#students));
    } catch (error) {
      console.warn("تعذّر حفظ البيانات في المتصفح.", error);
    }
  }
}

/* ==========================================================
   ٣) دوال مساعدة صغيرة
   ========================================================== */
const $ = (id) => document.getElementById(id);

// تقريب لخانة عشرية واحدة بدون أصفار زائدة (82.0 تظهر 82)
const fmt = (number) => String(Math.round(number * 10) / 10);

// توحيد الأحرف العربية المتشابهة حتى يجد البحث "احمد" عند كتابة "أحمد"
function normalizeArabic(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");
}

// إنشاء عنصر DOM بدون innerHTML، فلا يمكن حقن HTML عبر اسم الطالب
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") node.className = value;
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

function statusBadge(student) {
  return el("span", { class: `badge badge-${student.status}` }, STATUS_LABELS[student.status]);
}

// جملة تشرح سبب حالة الطالب (تُستخدم في التفاصيل والتقرير)
function explainStatus(student) {
  const grades = student.grades;
  const totalMercy = student.mercyMarks.reduce((sum, mark) => sum + mark, 0);

  if (student.status === "barred") {
    return `نسبة حضوره ${fmt(student.attendancePercent)}% وهي أقل من الحد الأدنى ${CONFIG.minAttendance}%.`;
  }
  if (student.status === "mercy") {
    return `أُضيفت ${totalMercy} درجة رأفة لرفع المواد الراسبة إلى ${CONFIG.passMark}.`;
  }
  if (student.status === "fail") {
    const failedNames = CONFIG.subjects.filter((_, index) => grades[index] < CONFIG.passMark);
    const totalShortfall = grades.reduce((sum, g) => sum + Math.max(0, CONFIG.passMark - g), 0);
    return `راسب في: ${failedNames.join("، ")}. مجموع النقص ${totalShortfall} درجة ويتجاوز حد الرأفة (${CONFIG.mercyPool}).`;
  }
  return "اجتاز جميع المواد بنسبة حضور مقبولة.";
}

/* ==========================================================
   ٤) حالة التطبيق والتنقل
   ========================================================== */
const registry = new StudentRegistry();
let editingId = null;       // رقم الطالب الجاري تعديله (null عند التسجيل الجديد)
let pendingDeleteId = null; // رقم الطالب بانتظار تأكيد الحذف
const gradeInputs = [];
let toastTimer;

function showView(name) {
  document.querySelectorAll(".view").forEach((view) => {
    view.hidden = view.id !== `view-${name}`;
  });
  // صفحة التفاصيل تتبع قسم السجل في الشريط الجانبي
  const activeLink = name === "details" ? "records" : name;
  document.querySelectorAll(".rail-link").forEach((link) => {
    const isActive = link.dataset.view === activeLink;
    link.classList.toggle("is-active", isActive);
    if (isActive) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (name === "records") renderRecords();
  if (name === "report") renderReport();
  window.scrollTo(0, 0);
}

function showToast(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3000);
}

/* ==========================================================
   ٥) عرض السجل
   ========================================================== */
function renderRecords() {
  const stats = registry.statistics();
  const summary = [
    ["عدد الطلاب", stats ? stats.count : 0],
    ["متوسط المعدلات", stats ? fmt(stats.average) : "—"],
    ["نسبة النجاح", stats ? `${fmt(stats.passRate)}%` : "—"],
    ["محرومون بسبب الغياب", stats ? stats.byStatus.barred : 0]
  ];
  $("summaryStrip").replaceChildren(
    ...summary.map(([label, value]) =>
      el("div", {}, el("span", { class: "strip-label" }, label), el("strong", { class: "strip-value" }, value))
    )
  );

  const students = registry.search({
    text: $("searchInput").value,
    status: $("statusFilter").value,
    sortBy: $("sortSelect").value
  });
  const total = registry.all.length;

  $("studentsBody").replaceChildren(...students.map(buildStudentRow));
  $("tableWrap").hidden = students.length === 0;
  $("emptyState").hidden = students.length > 0;
  $("sampleButton").hidden = total > 0;
  $("emptyMessage").textContent =
    total === 0 ? "لم يُسجَّل أي طالب بعد." : "لا يوجد طلاب مطابقون للبحث أو التصفية.";
  $("resultCount").textContent = total === 0 ? "" : `يعرض ${students.length} من ${total} طالب`;
}

function buildStudentRow(student) {
  const mercyTotal = student.mercyMarks.reduce((sum, mark) => sum + mark, 0);
  const averageCell = el("td", { "data-label": "المعدل" }, fmt(student.finalAverage));
  if (mercyTotal > 0) {
    averageCell.append(" ", el("span", { class: "pen" }, `+${mercyTotal}`));
  }

  const actionButton = (action, label) =>
    el("button", { type: "button", class: "btn-text", "data-action": action, "data-id": student.id }, label);

  return el(
    "tr",
    {},
    el("th", { scope: "row", class: "cell-name" }, student.name),
    el("td", { "data-label": "رقم الطالب" }, student.id),
    averageCell,
    el("td", { "data-label": "الحضور" }, `${fmt(student.attendancePercent)}%`),
    el("td", { "data-label": "الحالة" }, statusBadge(student)),
    el(
      "td",
      { class: "cell-actions" },
      actionButton("view", "عرض"),
      actionButton("edit", "تعديل"),
      actionButton("delete", "حذف")
    )
  );
}

/* ==========================================================
   ٦) تفاصيل الطالب
   ========================================================== */
function openDetails(id) {
  const student = registry.find(id);
  if (!student) return showView("records");

  const grades = student.grades;
  const mercy = student.mercyMarks;
  const finals = student.finalGrades;
  const failing = (grade) => (grade < CONFIG.passMark ? "is-failing" : "");

  const subjectRows = CONFIG.subjects.map((subject, index) =>
    el(
      "tr",
      {},
      el("th", { scope: "row" }, subject),
      el("td", { class: failing(grades[index]) }, grades[index]),
      el("td", {}, mercy[index] > 0 ? el("span", { class: "pen" }, `+${mercy[index]}`) : "—"),
      el("td", { class: failing(finals[index]) }, finals[index])
    )
  );

  const figures = [
    ["المعدل قبل الرأفة", fmt(student.rawAverage)],
    ["المعدل النهائي", fmt(student.finalAverage)],
    ["التقدير", student.level ?? "—"],
    ["الحضور", `${student.attendedSessions} من ${CONFIG.totalSessions} حصة`]
  ];

  const meter = el(
    "div",
    { class: "meter", role: "img", "aria-label": `نسبة الحضور ${fmt(student.attendancePercent)}%` },
    el("div", {
      class: `meter-fill ${student.isBarred ? "fill-barred" : "fill-pass"}`,
      style: `width:${student.attendancePercent}%`
    }),
    el("span", { class: "meter-mark", style: `inset-inline-start:${CONFIG.minAttendance}%` })
  );

  $("detailsContent").replaceChildren(
    el(
      "article",
      { class: "sheet" },
      el(
        "header",
        { class: "sheet-head" },
        el("div", {}, el("h1", {}, student.name), el("p", { class: "muted" }, `رقم الطالب ${student.id}`)),
        statusBadge(student)
      ),
      el(
        "div",
        { class: "sheet-body" },
        el(
          "table",
          { class: "subjects-table" },
          el(
            "thead",
            {},
            el(
              "tr",
              {},
              ...["المادة", "الدرجة", "الرأفة", "النهائية"].map((title) => el("th", { scope: "col" }, title))
            )
          ),
          el("tbody", {}, ...subjectRows)
        ),
        el(
          "div",
          { class: "sheet-side" },
          el(
            "dl",
            { class: "figures" },
            ...figures.flatMap(([label, value]) => [el("dt", {}, label), el("dd", {}, value)])
          ),
          el("p", { class: "meter-caption" }, `الحضور ${fmt(student.attendancePercent)}% (الحد الأدنى ${CONFIG.minAttendance}%)`),
          meter
        )
      ),
      el("p", { class: `verdict verdict-${student.status}` }, explainStatus(student)),
      el(
        "div",
        { class: "sheet-actions no-print" },
        el("button", { type: "button", class: "btn", "data-action": "edit", "data-id": id }, "تعديل البيانات"),
        el("button", { type: "button", class: "btn", id: "printSheetButton" }, "طباعة النتيجة"),
        el("button", { type: "button", class: "btn btn-danger", "data-action": "delete", "data-id": id }, "حذف الطالب")
      )
    )
  );
  $("printSheetButton").addEventListener("click", () => window.print());
  showView("details");
}

/* ==========================================================
   ٧) النموذج (تسجيل وتعديل)
   ========================================================== */
function buildGradeFields() {
  CONFIG.subjects.forEach((subject, index) => {
    const input = el("input", {
      class: "input",
      id: `field-grade-${index}`,
      type: "text",
      inputmode: "numeric",
      maxlength: "3",
      autocomplete: "off",
      "aria-describedby": `error-grade-${index}`
    });
    gradeInputs.push(input);
    $("gradeFields").append(
      el(
        "div",
        { class: "grade-cell" },
        el("label", { for: input.id }, subject),
        input,
        el("p", { class: "field-error", id: `error-grade-${index}` })
      )
    );
  });
}

function renderRulesNote() {
  const levels = CONFIG.gradeLevels.map((level) => `${level.label} من ${level.min}`).join("، ");
  const rules = [
    `درجة كل مادة من 0 إلى ${CONFIG.maxGrade}، والنجاح من ${CONFIG.passMark}.`,
    `الحضور محسوب من ${CONFIG.totalSessions} حصة. أقل من ${CONFIG.minAttendance}% يعني الحرمان.`,
    `الرأفة: إذا كان مجموع النقص في المواد الراسبة ${CONFIG.mercyPool} درجات أو أقل، تُرفع هذه المواد إلى ${CONFIG.passMark}. لا رأفة للمحروم.`,
    `التقدير: ${levels}.`
  ];
  $("rulesList").replaceChildren(...rules.map((rule) => el("li", {}, rule)));
}

function openForm(student = null) {
  editingId = student ? student.id : null;
  clearFormErrors();
  $("studentForm").reset();
  $("formTitle").textContent = student ? "تعديل بيانات الطالب" : "تسجيل طالب جديد";
  $("submitButton").textContent = student ? "حفظ التعديلات" : "إضافة الطالب";

  if (student) {
    $("field-id").value = student.id;
    $("field-name").value = student.name;
    $("field-attended").value = student.attendedSessions;
    student.grades.forEach((grade, index) => (gradeInputs[index].value = grade));
  }
  showView("form");
  $("field-id").focus();
}

function clearFormErrors() {
  document.querySelectorAll(".field-error").forEach((message) => (message.textContent = ""));
  document.querySelectorAll("[aria-invalid]").forEach((input) => input.removeAttribute("aria-invalid"));
}

function showFieldError(field, message) {
  const input = $(`field-${field}`);
  input.setAttribute("aria-invalid", "true");
  $(`error-${field}`).textContent = message;
  input.focus();
}

function handleFormSubmit(event) {
  event.preventDefault();
  clearFormErrors();
  try {
    // الـ constructor والـ setters ترمي ValidationError عند أول قيمة غير صالحة
    const student = new Student(
      $("field-id").value,
      $("field-name").value,
      gradeInputs.map((input) => input.value),
      $("field-attended").value
    );
    if (editingId) {
      registry.update(editingId, student);
      showToast("تم حفظ التعديلات");
    } else {
      registry.add(student);
      showToast("تمت إضافة الطالب");
    }
    showView("records");
  } catch (error) {
    if (error instanceof ValidationError) {
      showFieldError(error.field, error.message);
    } else {
      console.error(error);
      showToast("حدث خطأ غير متوقع أثناء الحفظ.");
    }
  }
}

/* ==========================================================
   ٨) الحذف
   ========================================================== */
function askDelete(id) {
  const student = registry.find(id);
  if (!student) return;
  pendingDeleteId = id;
  $("deleteMessage").textContent = `سيُحذف الطالب «${student.name}» (${student.id}) نهائياً من السجل.`;
  $("deleteDialog").showModal();
}

function handleDeleteClosed() {
  const dialog = $("deleteDialog");
  if (dialog.returnValue === "confirm" && pendingDeleteId) {
    registry.remove(pendingDeleteId);
    showToast("تم حذف الطالب");
    showView("records");
  }
  pendingDeleteId = null;
  dialog.returnValue = "";
}

/* ==========================================================
   ٩) التقرير
   ========================================================== */
function statItem(label, value, note = "") {
  return el(
    "div",
    {},
    el("span", { class: "strip-label" }, label),
    el("strong", { class: "strip-value" }, value),
    note ? el("span", { class: "strip-note" }, note) : ""
  );
}

function barRow(label, percent, valueText, colorClass) {
  return el(
    "div",
    { class: "bar-row" },
    el("span", { class: "bar-label" }, label),
    el("div", { class: "bar-track" }, el("div", { class: `bar-fill ${colorClass}`, style: `width:${percent}%` })),
    el("span", { class: "bar-value" }, valueText)
  );
}

function reportSection(title, ...content) {
  return el("section", { class: "report-section" }, el("h2", {}, title), ...content);
}

function renderReport() {
  const date = new Date().toLocaleDateString("ar-EG-u-nu-latn", { year: "numeric", month: "long", day: "numeric" });
  $("reportDate").textContent = `تاريخ إنشاء التقرير: ${date}`;

  const stats = registry.statistics();
  if (!stats) {
    $("reportContent").replaceChildren(el("p", { class: "empty-inline" }, "لا توجد بيانات لإنشاء تقرير. سجّل طلاباً أولاً."));
    return;
  }

  const figures = el(
    "div",
    { class: "strip" },
    statItem("عدد الطلاب", stats.count),
    statItem("متوسط المعدلات", fmt(stats.average)),
    statItem("نسبة النجاح", `${fmt(stats.passRate)}%`),
    statItem("متوسط الحضور", `${fmt(stats.attendanceAverage)}%`),
    statItem("أعلى معدل", fmt(stats.highest.finalAverage), stats.highest.name),
    statItem("أقل معدل", fmt(stats.lowest.finalAverage), stats.lowest.name)
  );

  const statusBars = Object.entries(STATUS_LABELS).map(([key, label]) => {
    const percent = (stats.byStatus[key] * 100) / stats.count;
    return barRow(label, percent, `${stats.byStatus[key]} (${fmt(percent)}%)`, `fill-${key}`);
  });

  const subjectBars = stats.subjectAverages.map((subject) =>
    barRow(subject.name, subject.average, fmt(subject.average), "fill-blue")
  );

  const rankingRows = stats.ranked.map((student, index) =>
    el(
      "tr",
      {},
      el("td", {}, index + 1),
      el("th", { scope: "row" }, student.name),
      el("td", {}, student.id),
      el("td", {}, fmt(student.finalAverage)),
      el("td", {}, statusBadge(student))
    )
  );
  const ranking = el(
    "div",
    { class: "table-wrap" },
    el(
      "table",
      { class: "ranking-table" },
      el(
        "thead",
        {},
        el("tr", {}, ...["الترتيب", "الطالب", "رقم الطالب", "المعدل", "الحالة"].map((title) => el("th", { scope: "col" }, title)))
      ),
      el("tbody", {}, ...rankingRows)
    )
  );

  const needsFollowUp = stats.ranked.filter((student) => student.status !== "pass");
  const followUp = needsFollowUp.length
    ? el(
        "ul",
        { class: "follow-list" },
        ...needsFollowUp.map((student) =>
          el("li", {}, el("strong", {}, student.name), " ", statusBadge(student), el("p", { class: "muted" }, explainStatus(student)))
        )
      )
    : el("p", { class: "empty-inline" }, "لا توجد حالات تحتاج متابعة.");

  $("reportContent").replaceChildren(
    figures,
    reportSection("توزيع النتائج", ...statusBars),
    reportSection("متوسط كل مادة", ...subjectBars),
    reportSection("ترتيب الطلاب حسب المعدل", ranking),
    reportSection("حالات تحتاج متابعة", followUp)
  );
}

/* ==========================================================
   ١٠) بيانات تجريبية (لتجربة النظام فقط)
   تغطي الحالات الحدّية: رأفة، نقص أكبر من حد الرأفة، حرمان، حضور = 75% بالضبط
   ========================================================== */
const SAMPLE_STUDENTS = [
  ["20240101", "أحمد محمود السيد", [92, 88, 95, 90, 85], 38],
  ["20240102", "منى إبراهيم حسن", [78, 82, 70, 75, 80], 36],
  ["20240103", "يوسف علي عبد الله", [48, 65, 70, 60, 72], 35],
  ["20240104", "سارة خالد فتحي", [45, 49, 70, 66, 58], 34],
  ["20240105", "عمر حسام الدين", [60, 55, 52, 58, 61], 24],
  ["20240106", "هدى مصطفى كمال", [49, 48, 50, 52, 55], 32],
  ["20240107", "كريم عادل نصر", [35, 40, 55, 60, 50], 38],
  ["20240108", "نور الهدى سعيد", [70, 66, 74, 81, 77], 30]
];

function loadSampleData() {
  try {
    SAMPLE_STUDENTS.forEach((row) => registry.add(new Student(...row)));
    showToast("تم تحميل البيانات التجريبية");
  } catch (error) {
    console.error(error);
    showToast("تعذّر تحميل البيانات التجريبية.");
  }
  renderRecords();
}

/* ==========================================================
   ١١) التهيئة وربط الأحداث
   ========================================================== */
function init() {
  Object.entries(STATUS_LABELS).forEach(([key, label]) => {
    $("statusFilter").append(el("option", { value: key }, label));
  });
  $("maxGradeHint").textContent = CONFIG.maxGrade;
  $("totalSessionsHint").textContent = CONFIG.totalSessions;
  buildGradeFields();
  renderRulesNote();

  document.querySelectorAll(".rail-link").forEach((link) =>
    link.addEventListener("click", () => (link.dataset.view === "form" ? openForm() : showView(link.dataset.view)))
  );
  $("newStudentButton").addEventListener("click", () => openForm());
  $("cancelFormButton").addEventListener("click", () => showView("records"));
  $("backButton").addEventListener("click", () => showView("records"));
  $("printReportButton").addEventListener("click", () => window.print());
  $("sampleButton").addEventListener("click", loadSampleData);

  ["searchInput", "statusFilter", "sortSelect"].forEach((id) => {
    $(id).addEventListener("input", renderRecords);
  });

  // أزرار (عرض / تعديل / حذف) في الجدول وصفحة التفاصيل عبر تفويض الأحداث
  document.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;
    if (action === "view") openDetails(id);
    if (action === "edit") openForm(registry.find(id));
    if (action === "delete") askDelete(id);
  });

  $("studentForm").addEventListener("submit", handleFormSubmit);
  $("deleteDialog").addEventListener("close", handleDeleteClosed);

  showView("records");
}

init();
