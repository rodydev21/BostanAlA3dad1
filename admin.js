// ============================
//  لوحة تحكم المعلم + Firebase (نسخة مصححة)
// ============================
document.addEventListener('DOMContentLoaded', async () => {
  // --- تهيئة Firebase ---
  const app = firebase.initializeApp(firebaseConfig);
  const auth = firebase.auth();
  const db = firebase.database();

  const GAME_ID = 'tens-ones-v1';
  
  try {
    await auth.signInAnonymously();
    console.log('تم تسجيل الدخول إلى Firebase بنجاح');
  } catch (error) {
    console.error('خطأ في تسجيل الدخول إلى Firebase:', error);
    alert('حدث خطأ في الاتصال بقاعدة البيانات. يرجى التحقق من اتصال الإنترنت وإعدادات Firebase.');
    return;
  }

  const statsRef = db.ref(`games/${GAME_ID}/stats`);
  const studentsRoot = db.ref(`games/${GAME_ID}/students`);

  // --- متغيرات لتخزين البيانات والتحكم بالفرز ---
  let allStudents = [];
  let currentSort = { key: 'lastSeen', order: 'desc' };

  // --- جلب عناصر الواجهة ---
  const elements = {
    studentsCount: document.getElementById('students-count'),
    correctAnswers: document.getElementById('correct-answers'),
    wrongAnswers: document.getElementById('wrong-answers'),
    totalCoins: document.getElementById('total-coins'),
    studentsRows: document.getElementById('students-rows'),
    searchInput: document.getElementById('search-input'),
    resetBtn: document.getElementById('reset-counter'),
    copyLinkBtn: document.getElementById('copy-link'),
    gameLinkInput: document.getElementById('game-link'),
    sortHeaders: document.querySelectorAll('.students-table th[data-sort]'),
  };

  // --- دوال العرض والتحديث ---

  /**
   * دالة لفرز وعرض بيانات الطلاب في الجدول
   * @param {Array} studentsData - مصفوفة بيانات الطلاب
   */
  const renderTable = (studentsData) => {
    // 1. فرز البيانات
    studentsData.sort((a, b) => {
      let valA = a[1]?.[currentSort.key] || 0;
      let valB = b[1]?.[currentSort.key] || 0;
      
      if (currentSort.key === 'id') { // فرز خاص بالهوية النصية
        valA = a[0];
        valB = b[0];
        return currentSort.order === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      
      return currentSort.order === 'asc' ? valA - valB : valB - valA;
    });
    
    // 2. تحديث رؤوس الجدول لإظهار أيقونة الفرز الحالية
    elements.sortHeaders.forEach(th => {
      th.classList.remove('sort-asc', 'sort-desc');
      const icon = th.querySelector('.fa-sort');
      if (th.dataset.sort === currentSort.key) {
        th.classList.add(currentSort.order === 'asc' ? 'sort-asc' : 'sort-desc');
      }
    });

    // 3. عرض البيانات في الجدول
    elements.studentsRows.innerHTML = '';
    if (studentsData.length === 0) {
      elements.studentsRows.innerHTML = `<tr><td colspan="7">لا يوجد طلاب حتى الآن...</td></tr>`;
      return;
    }

    studentsData.forEach(([id, st], idx) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td title="${id}">${id.slice(0, 10)}...</td>
        <td>${st.coins || 0}</td>
        <td>${st.correct || 0}</td>
        <td>${st.wrong || 0}</td>
        <td>${st.plays || 0}</td>
        <td>${st.lastSeen ? new Date(st.lastSeen).toLocaleString('ar-EG') : '-'}</td>
      `;
      elements.studentsRows.appendChild(tr);
    });
  };

  // --- ربط الأحداث ---

  // الاستماع الفوري للإحصائيات العامة
  statsRef.on('value', snap => {
    const s = snap.val() || {};
    elements.studentsCount.textContent = s.studentsCount || 0;
    elements.correctAnswers.textContent = s.correctAnswers || 0;
    elements.wrongAnswers.textContent = s.wrongAnswers || 0;
    elements.totalCoins.textContent = s.totalCoins || 0;
  }, error => {
    console.error('خطأ في جلب الإحصائيات:', error);
  });

  // تحميل وتحديث جدول الطلاب في الوقت الفعلي
  studentsRoot.on('value', snap => {
    try {
      const data = snap.val() || {};
      allStudents = Object.entries(data); // تحويل الكائن إلى مصفوفة
      renderTable(allStudents.filter(student => student[0].includes(elements.searchInput.value)));
    } catch (error) {
      console.error('خطأ في جلب بيانات الطلاب:', error);
    }
  }, error => {
    console.error('خطأ في الاستماع لبيانات الطلاب:', error);
  });
  
  // حدث البحث
  elements.searchInput.addEventListener('input', (e) => {
    const searchTerm = e.target.value.toLowerCase();
    const filteredStudents = allStudents.filter(([id]) => id.toLowerCase().includes(searchTerm));
    renderTable(filteredStudents);
  });

  // حدث الفرز عند النقر على رؤوس الجدول
  elements.sortHeaders.forEach(th => {
    th.addEventListener('click', () => {
      const sortKey = th.dataset.sort;
      if (currentSort.key === sortKey) {
        currentSort.order = currentSort.order === 'asc' ? 'desc' : 'asc';
      } else {
        currentSort.key = sortKey;
        currentSort.order = 'desc'; // الترتيب الافتراضي تنازلي
      }
      renderTable(allStudents.filter(student => student[0].includes(elements.searchInput.value)));
    });
  });

  // زر تصفير جميع الإحصائيات
  elements.resetBtn.addEventListener('click', async () => {
    if (!confirm('هل أنت متأكد من تصفير جميع الإحصائيات؟ هذا الإجراء لا يمكن التراجع عنه.')) return;
    try {
      await statsRef.set({ studentsCount: 0, correctAnswers: 0, wrongAnswers: 0, totalCoins: 0 });
      await db.ref(`games/${GAME_ID}/students`).remove();
      await db.ref(`games/${GAME_ID}/uniqueFlags`).remove();
      alert('تم تصفير جميع الإحصائيات بنجاح.');
    } catch (e) {
      console.error(e);
      alert('حدث خطأ أثناء التصفير. قد تكون هناك مشكلة في أذونات قاعدة البيانات.');
    }
  });

  // إعداد رابط اللعبة وزر النسخ
  (() => {
    const gameLink = window.location.href.replace('admin.html', 'game.html');
    elements.gameLinkInput.value = gameLink;
    elements.copyLinkBtn.addEventListener('click', function() {
      elements.gameLinkInput.select();
      document.execCommand('copy');
      // إظهار رسالة تأكيد مؤقتة
      this.innerHTML = '<i class="fas fa-check"></i>';
      setTimeout(() => {
        this.innerHTML = '<i class="fas fa-copy"></i>';
      }, 1500);
    });
  })();

});