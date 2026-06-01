import ConsentRecord from '../models/ConsentRecord';

class ConsentService {
  async recordConsent(data: {
    userId: string;
    courseId?: string;
    agreed: boolean;
    policyVersion: string;
    consentTextHash: string;
    ip?: string;
    userAgent?: string;
    source?: string;
  }) {
    const existing = await ConsentRecord.findOne({
      where: {
        userId: data.userId,
        courseId: data.courseId || null,
        consentType: 'presence_guard',
      },
      order: [['created_at', 'DESC']],
    });

    if (existing) {
      await existing.update({
        agreed: data.agreed,
        agreedAt: data.agreed ? new Date() : null,
        revokedAt: data.agreed ? null : new Date(),
        policyVersion: data.policyVersion,
        consentTextHash: data.consentTextHash,
        ip: data.ip || null,
        userAgent: data.userAgent || null,
        source: data.source || null,
      });
      return existing;
    }

    return ConsentRecord.create({
      userId: data.userId,
      courseId: data.courseId || null,
      consentType: 'presence_guard',
      policyVersion: data.policyVersion,
      consentTextHash: data.consentTextHash,
      agreed: data.agreed,
      agreedAt: data.agreed ? new Date() : null,
      ip: data.ip || null,
      userAgent: data.userAgent || null,
      source: data.source || null,
    });
  }

  async revokeConsent(userId: string, courseId?: string) {
    const record = await ConsentRecord.findOne({
      where: {
        userId,
        courseId: courseId || null,
        consentType: 'presence_guard',
      },
      order: [['created_at', 'DESC']],
    });

    if (record) {
      await record.update({
        agreed: false,
        revokedAt: new Date(),
      });
    }

    return record;
  }

  async getConsentStatus(userId: string, courseId?: string) {
    const where: any = {
      userId,
      consentType: 'presence_guard',
    };
    if (courseId) {
      where.courseId = courseId;
    }

    const record = await ConsentRecord.findOne({
      where,
      order: [['created_at', 'DESC']],
    });

    return {
      hasConsented: record ? record.agreed : false,
      policyVersion: record?.policyVersion || null,
      agreedAt: record?.agreedAt || null,
      revokedAt: record?.revokedAt || null,
    };
  }
}

export default new ConsentService();
