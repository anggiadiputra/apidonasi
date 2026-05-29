"use strict";
/**
 * Prioritized CS Rotator Algorithm
 * Berdasarkan spesifikasi PRD §5.4
 *
 * Mendistribusikan chat/donasi baru ke CS secara proporsional berdasarkan bobot prioritas
 * dan beban kerja nyata hari ini (jumlah donasi yang sudah ditangani CS hari ini).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.rotateCS = rotateCS;
function rotateCS(csConfigList, donationsToday) {
    if (csConfigList.length === 0) {
        throw new Error("CS configuration list cannot be empty");
    }
    // Jika hanya ada 1 CS, langsung pilih CS tersebut
    if (csConfigList.length === 1) {
        return csConfigList[0].csId;
    }
    // Hitung total prioritas
    const totalPriority = csConfigList.reduce((acc, curr) => acc + curr.priority, 0);
    if (totalPriority === 0) {
        // Jika semua prioritas 0, default ke CS pertama
        return csConfigList[0].csId;
    }
    // Hitung total donasi hari ini
    const totalDonationsToday = Object.values(donationsToday).reduce((acc, curr) => acc + curr, 0);
    // Jika belum ada donasi sama sekali hari ini, pilih CS dengan prioritas tertinggi
    if (totalDonationsToday === 0) {
        const sortedByPriority = [...csConfigList].sort((a, b) => b.priority - a.priority);
        return sortedByPriority[0].csId;
    }
    // Jalankan algoritma prioritas dari PRD §5.4
    for (const cs of csConfigList) {
        const priorityPercentage = cs.priority / totalPriority;
        const currentDonations = donationsToday[cs.csId] || 0;
        const workloadPercentage = currentDonations / totalDonationsToday;
        // Jika kinerja CS ini masih di bawah porsi prioritasnya, tugaskan ke CS ini
        if (workloadPercentage <= priorityPercentage) {
            return cs.csId;
        }
    }
    // Fallback: Jika semua sudah memenuhi atau melampaui porsi, pilih CS yang beban kerjanya paling kecil hari ini
    let selectedCsId = csConfigList[0].csId;
    let minDonations = donationsToday[selectedCsId] || 0;
    for (let i = 1; i < csConfigList.length; i++) {
        const currentCsId = csConfigList[i].csId;
        const currentDonations = donationsToday[currentCsId] || 0;
        if (currentDonations < minDonations) {
            minDonations = currentDonations;
            selectedCsId = currentCsId;
        }
    }
    return selectedCsId;
}
