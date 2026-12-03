/* Demo data inserted the first time the database is empty (moved here from the browser so that
 * passwords and recovery keys are never shipped to visitors). */

type AnyRecord = Record<string, any>;

let cache: { users: AnyRecord[]; records: { collection: string; data: AnyRecord }[] } | null = null;

function build() {
  const users: AnyRecord[] = [];
  const recs: { collection: string; data: AnyRecord }[] = [];
  const state = { users: [], lessons: [], videos: [], labs3d: [], exams: [], results: [], worklogs: [] } as Record<string, AnyRecord[]>;
  const saveRecord = (collection: string, data: AnyRecord, _push?: boolean) => {
    if (collection === "users") users.push(data);
    else recs.push({ collection, data });
  };

  (() => {
      if (state.users.length === 0) {
        const defaultUsers = [
          {
            id: 'user_teacher_1', role: 'teacher', username: 'teacher', password: '1234',
            fullName: 'G. Byambaa (Биологийн багш)', secret: 'BIOMONGOL',
            lastActive: Date.now(), totalActiveMinutes: 140, updatedAt: Date.now()
          },
          {
            id: 'user_student_1', role: 'student', username: 'student', password: '1234',
            fullName: 'Э. Тэмүүлэн', grade: '12', section: 'А', secret: '1234',
            bonusPoints: 14, completedItems: ['les_1', 'vid_1'],
            lastActive: Date.now() - 120000, totalActiveMinutes: 85,
            mentorNote: 'ЭЕШ-ийн Генетикийн бодлогууд дээр сайн ажиллаж байна. VII–VIII түвшний экологийн бодлогоо бататгаарай.',
            updatedAt: Date.now()
          },
          {
            id: 'user_student_2', role: 'student', username: 'anujin12', password: '1234',
            fullName: 'Б. Анужин', grade: '12', section: 'А', secret: '1234',
            bonusPoints: 19, completedItems: ['les_1', 'les_2', 'vid_1', 'lab_1'],
            lastActive: Date.now() - 1800000, totalActiveMinutes: 112,
            mentorNote: 'Маш идэвхтэй суралцаж байна. ЭЕШ-ийн 800 онооны зорилтод ойрхон байна!',
            updatedAt: Date.now()
          },
          {
            id: 'user_student_3', role: 'student', username: 'bat9', password: '1234',
            fullName: 'Д. Бат-Эрдэнэ', grade: '9', section: 'Б', secret: '1234',
            bonusPoints: 8, completedItems: ['les_3'],
            lastActive: Date.now() - 7200000, totalActiveMinutes: 42,
            mentorNote: 'Хүний биеийн эрхтэн тогтолцооны сэдвийг давтан үзнэ үү.',
            updatedAt: Date.now()
          }
        ];
        for (const u of defaultUsers) saveRecord('users', u, false);
      }

      if (state.lessons.length === 0) {
        const seedLessons = [
          {
            id: 'les_1', grade: '12', title: 'ДНХ-ийн репликаци, транскрипци ба трансляци (ЭЕШ)',
            sourceType: 'eSchool Quiz', url: 'https://content.eschool.mn/teacher/quiz',
            points: 5, description: 'Молекул биологийн төв догма, кодон ба антикодоны харилцан үйлчлэл, уургийн нийлэгжилтийн үе шатууд.',
            content: '1. Мэдлэг: ДНХ-ийн хагас консерватив репликацийн ферментүүд (Хеликаза, ДНХ полимераза, Лигаза).\n2. Чадвар: мРНХ-ийн дарааллаас амин хүчлийн дарааллыг генетикийн кодын хүснэгтээр тодорхойлох.\n3. Хэрэглээ: ЭЕШ-ийн молекул биологийн тооцооллын бодлого бодох.',
            createdAt: Date.now() - 86400000, updatedAt: Date.now()
          },
          {
            id: 'les_2', grade: '10', title: 'Эсийн амьсгал ба АТФ-ийн нийлэгжилт (Гликолиз, Кребсийн мөчлөг)',
            sourceType: 'Medle.mn', url: 'https://medle.mn',
            points: 4, description: 'Аэроб ба анаэроб амьсгалын энергийн гарц, митохондрийн крист дээрх электрон дамжуулах хэлхээ.',
            content: 'Глюкозын 1 молекул бүрэн исэлдэхэд нийт 36–38 молекул АТФ үүснэ. Гликолиз цитоплазмд, Кребсийн мөчлөг митохондрийн матрикст явагдана.',
            createdAt: Date.now() - 172800000, updatedAt: Date.now()
          },
          {
            id: 'les_3', grade: '8', title: 'Хүний зүрх судасны тогтолцоо ба Цусны эргэлтийн их, бага vòng',
            sourceType: 'Medle.mn', url: 'https://medle.mn',
            points: 3, description: 'Зүрхний 4 тасалгаа, хавхлагуудын үүрэг, артери ба венийн судасны бүтцийн ялгаа.',
            content: 'Цусны бага эргэлт баруун ховдлоос эхэлж уушгиар дамжин зүүн тосгуурт цутгана.',
            createdAt: Date.now() - 250000000, updatedAt: Date.now()
          },
          {
            id: 'les_4', grade: '6', title: 'Ургамал ба Амьтны эсийн бүтцийн ялгаа',
            sourceType: 'eSchool Quiz', url: 'https://content.eschool.mn/teacher/quiz',
            points: 3, description: 'Эсийн хана, хлоропласт, төвийн вакуоль зэрэг ургамлын эсийн онцлог эрхтэнцрүүд.',
            content: 'Ургамлын эс целлюлозон эсийн ханатай, гэрлийн энергийг шингээх хлоропласттай байдаг.',
            createdAt: Date.now() - 300000000, updatedAt: Date.now()
          }
        ];
        for (const l of seedLessons) saveRecord('lessons', l, false);
      }

      if (state.videos.length === 0) {
        const seedVideos = [
          {
            id: 'vid_1', grade: '12', title: 'Митоз ба Мейоз хуваагдлын харьцуулалт (ЭЕШ Видео хичээл)',
            url: 'https://www.youtube.com/watch?v=f-ldPgEfAHI', points: 5,
            description: 'Хромосомын бүрдэл (2n → n), кроссинговер болон гамет үүсэх үйл явцын анимаци тайлбар.',
            updatedAt: Date.now()
          },
          {
            id: 'vid_2', grade: '9', title: 'Мэдрэлийн эс (Нейрон) ба Рефлексийн нум',
            url: 'https://medle.mn', points: 4,
            description: 'Мэдрэлийн сэрэл синапсаар дамжих механизм ба болзолт, болзолт бус рефлекс.',
            updatedAt: Date.now()
          }
        ];
        for (const v of seedVideos) saveRecord('videos', v, false);
      }

      if (state.labs3d.length === 0) {
        const seedLabs = [
          {
            id: 'lab_1', grade: '12', title: '3D ДНХ Давхар мушгиа ба Комплементар сууриуд',
            url: 'https://phet.colorado.edu', points: 5,
            description: 'ДНХ-ийн нуклеотидын хослол ба устөрөгчийн холбоог 3D орчинд шинжлэх лаборатори.',
            updatedAt: Date.now()
          },
          {
            id: 'lab_2', grade: '7', title: '3D Эукариот эсийн эрхтэнцрүүдийн интерактив загвар',
            url: 'https://phet.colorado.edu', points: 4,
            description: 'Бөөм, митохондри, рибосом, Гольджийн аппаратын 3 хэмжээст байрлал.',
            updatedAt: Date.now()
          }
        ];
        for (const lb of seedLabs) saveRecord('labs3d', lb, false);
      }

      if (state.exams.length === 0) {
        const seedExam = {
          id: 'exam_1',
          grade: '12',
          title: '12-р анги ЭЕШ Биологи — I–VIII түвшний жишиг сорил',
          source: 'https://content.eschool.mn/teacher/quiz',
          durationMinutes: 25,
          maxScore: 100,
          questions: [
            { id: 'q1', level: 'I', type: 'mcq', points: 10, prompt: 'Эсийн энергийн станц буюу АТФ нийлэгжүүлэгч эрхтэнцэр аль нь вэ?', options: ['Рибосом', 'Митохондри', 'Лизосом', 'Гольджийн аппарат'], answer: 'Митохондри' },
            { id: 'q2', level: 'II', type: 'mcq', points: 10, prompt: 'ДНХ-ийн молекулд Аденин (A) нь аль азотлог суурьтай комплементар холбогддог вэ?', options: ['Гуанин (G)', 'Цитозин (C)', 'Тимин (T)', 'Урацил (U)'], answer: 'Тимин (T)' },
            { id: 'q3', level: 'III', type: 'fill', points: 12, prompt: 'Нөхөж бичнэ үү: Ногоон ургамал нарны гэрлийн энергийг ашиглан шим бодис нийлэгжүүлэх үзэгдлийг ________ гэнэ.', answer: 'фотосинтез' },
            { id: 'q4', level: 'IV', type: 'mcq', points: 12, prompt: 'Хүний биеийн эсэд хэдэн хос аутосом хромосом байдаг вэ?', options: ['22 хос', '23 хос', '44 хос', '46 хос'], answer: '22 хос' },
            { id: 'q5', level: 'V', type: 'fill', points: 14, prompt: 'Нөхөж бичнэ үү: Мейоз хуваагдлын профаз I шатанд гомолог хромосомууд ижил хэсгээрээ солилцох үзэгдлийг ________ гэнэ.', answer: 'кроссинговер' },
            { id: 'q6', level: 'VI', type: 'match', points: 14, prompt: 'Холбох даалгавар: Амин хүчил тээвэрлэгч РНХ аль нь вэ?', options: ['мРНХ (Мэдээллийн)', 'тРНХ (Зөөврийн)', 'рРНХ (Рибосомын)', 'ДНХ'], answer: 'тРНХ (Зөөврийн)' },
            { id: 'q7', level: 'VII', type: 'mcq', points: 14, prompt: 'Дигибрид эрлийзжүүлэгт (AaBb × AaBb) фенотипийн харьцаа ямар байх вэ?', options: ['3:1', '1:2:1', '9:3:3:1', '1:1:1:1'], answer: '9:3:3:1' },
            { id: 'q8', level: 'VIII', type: 'mcq', points: 14, prompt: 'ДНХ-ийн нэг гинжинд А=24%, Т=26%, Г=20% бол нөгөө гинжинд Цитозин (Ц) хэдэн хувь байх вэ?', options: ['20%', '24%', '26%', '30%'], answer: '20%' }
          ],
          updatedAt: Date.now()
        };
        saveRecord('exams', seedExam, false);
      }

      if (state.results.length === 0) {
        const seedRes = [
          {
            id: 'res_1', studentId: 'user_student_1', studentName: 'Э. Тэмүүлэн', grade: '12',
            examId: 'exam_1', examTitle: '12-р анги ЭЕШ Биологи — I–VIII түвшний жишиг сорил',
            score: 86, maxScore: 100, achievedLevel: 'VII түвшин (Өндөр)',
            levelBreakdown: { I: 100, II: 100, III: 100, IV: 100, V: 100, VI: 100, VII: 100, VIII: 0 },
            date: new Date().toISOString().slice(0, 10), updatedAt: Date.now()
          },
          {
            id: 'res_2', studentId: 'user_student_2', studentName: 'Б. Анужин', grade: '12',
            examId: 'exam_1', examTitle: '12-р анги ЭЕШ Биологи — I–VIII түвшний жишиг сорил',
            score: 94, maxScore: 100, achievedLevel: 'VIII түвшин (Мастер)',
            levelBreakdown: { I: 100, II: 100, III: 100, IV: 100, V: 100, VI: 100, VII: 100, VIII: 100 },
            date: new Date().toISOString().slice(0, 10), updatedAt: Date.now()
          }
        ];
        for (const r of seedRes) saveRecord('results', r, false);
      }

      if (state.worklogs.length === 0) {
        const today = new Date().toISOString().slice(0, 10);
        const seedLogs = [
          {
            id: 'wl_1', date: today, grade: '12', type: 'ЭЕШ Давтлага', hours: 2, attendance: 96,
            topic: 'Молекул биологи ба Генетикийн бодлого бодох арга зүй', notes: 'Сурагчид I–VIII түвшний тест ажиллав',
            isMakeup: false, teacherName: 'Б. Оюунчимэг', updatedAt: Date.now()
          },
          {
            id: 'wl_2', date: today, grade: '9', type: 'Ээлжит хичээл', hours: 1.5, attendance: 92,
            topic: 'Мэдрэлийн тогтолцоо ба Дотоод шүүрлийн булчирхай', notes: '3D загвар ашиглав',
            isMakeup: true, teacherName: 'Б. Оюунчимэг', updatedAt: Date.now()
          }
        ];
        for (const w of seedLogs) saveRecord('worklogs', w, false);
      }
  })();

  return { users, records: recs };
}

export function seedUsers() {
  cache ||= build();
  return cache.users as Array<AnyRecord & { id: string; username: string; role: "teacher" | "student"; password: string; secret: string }>;
}

export function seedRecords() {
  cache ||= build();
  return cache.records;
}
