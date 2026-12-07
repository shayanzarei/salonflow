/** Email + SMS dispatch (Twilio, etc.). */
export const notificationService = {
  async sendReminder(bookingId: string) {
    void bookingId;
    return { ok: false as const };
  },
};
