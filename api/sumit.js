export default async function handler(req, res) {
  // אישור גישה מהאפליקציה
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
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
    // שליפת 5 המסמכים האחרונים מ-SUMIT כבדיקת חיבור (קריאה בלבד)
    const response = await fetch('https://api.sumit.co.il/accounting/documents/list/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        Credentials: {
          CompanyID: companyId,
          APIKey: apiKey
        },
        Paging: {
          StartIndex: 0,
          PageSize: 5
        }
      })
    });

    const data = await response.json();

    if (data.Status === 0) {
      return res.status(200).json({
        ok: true,
        message: 'החיבור ל-SUMIT עובד!',
        totalDocuments: data.Data?.Documents?.length || 0,
        recentDocuments: data.Data?.Documents || []
      });
    } else {
      return res.status(400).json({
        ok: false,
        sumitStatus: data.Status,
        error: data.UserErrorMessage || data.TechnicalErrorDetails || 'שגיאה מ-SUMIT'
      });
    }
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err.message
    });
  }
}
