export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // חסימת גישה ישירה מדפדפן (GET) כדי שהנתונים לא יהיו פתוחים סתם בכתובת
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const companyId = Number(process.env.SUMIT_COMPANY_ID);
  const apiKey = process.env.SUMIT_API_KEY;

  if (!companyId || !apiKey) {
    return res.status(500).json({
      ok: false,
      error: 'חסרים משתני סביבה SUMIT_COMPANY_ID או SUMIT_API_KEY ב-Vercel'
    });
  }

  try {
    const days = Number(req.body?.days) || 60;
    const now = new Date();
    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    const fromDateStr = cutoff.toISOString().slice(0, 10);
    const toDateStr = now.toISOString().slice(0, 10);

    let allDocs = [];
    let startIndex = 0;
    const pageSize = 100;

    // שליפה מדורגת עד 5 עמודים (500 מסמכים) כדי לא לפספס אף תשלום
    for (let page = 0; page < 5; page++) {
      const response = await fetch('https://api.sumit.co.il/accounting/documents/list/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          Credentials: {
            CompanyID: companyId,
            APIKey: apiKey
          },
          DateFrom: fromDateStr,
          DateTo: toDateStr,
          IncludeDrafts: false,
          Paging: {
            StartIndex: startIndex,
            PageSize: pageSize
          }
        })
      });

      const data = await response.json();
      if (data.Status !== 0) {
        return res.status(400).json({
          ok: false,
          error: data.UserErrorMessage || data.TechnicalErrorDetails || 'שגיאה מ-SUMIT'
        });
      }

      const docs = data.Data?.Documents || [];
      allDocs = allDocs.concat(docs);

      if (!data.Data?.HasNextPage || docs.length === 0) break;
      startIndex += docs.length;
    }

    // סינון בצד השרת: רק מסמכים מהטווח, לא טיוטות, וסכום חיובי (לא זיכויים/ביטולים)
    const payments = allDocs
      .filter(doc => {
        if (doc.IsDraft) return false;
        if (!doc.Date) return false;
        const docDate = doc.Date.slice(0, 10);
        if (docDate < fromDateStr) return false;
        return Number(doc.DocumentValue || 0) > 0;
      })
      .map(doc => ({
        customerId: doc.CustomerID,
        customerName: (doc.CustomerName || '').trim(),
        date: doc.Date.slice(0, 10),
        amount: Number(doc.DocumentValue || 0),
        documentNumber: doc.DocumentNumber,
        description: doc.Description || ''
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    return res.status(200).json({
      ok: true,
      fromDate: fromDateStr,
      toDate: toDateStr,
      totalPayments: payments.length,
      payments
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err.message
    });
  }
}
