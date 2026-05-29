"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateZakatPenghasilan = calculateZakatPenghasilan;
exports.calculateZakatMaal = calculateZakatMaal;
exports.calculateZakatFitrah = calculateZakatFitrah;
exports.calculateZakatPertanian = calculateZakatPertanian;
// Assume current gold price per gram in IDR (mock value, usually fetched from API or DB settings)
const GOLD_PRICE_PER_GRAM = 1000000;
const NISHAB_GOLD_GRAM = 85;
async function calculateZakatPenghasilan(request, reply) {
    const { salary, otherIncome = 0, debt = 0 } = request.body;
    try {
        const totalIncome = Number(salary) + Number(otherIncome);
        const netIncome = totalIncome - Number(debt);
        const nishabPerBulan = (GOLD_PRICE_PER_GRAM * NISHAB_GOLD_GRAM) / 12;
        let wajibZakat = false;
        let zakatAmount = 0;
        if (netIncome >= nishabPerBulan) {
            wajibZakat = true;
            zakatAmount = netIncome * 0.025; // 2.5%
        }
        return reply.send({
            success: true,
            data: {
                totalIncome,
                netIncome,
                nishabPerBulan,
                wajibZakat,
                zakatAmount
            }
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function calculateZakatMaal(request, reply) {
    const { gold, silver, cash, savings, property, debt = 0 } = request.body;
    try {
        const totalWealth = Number(gold || 0) + Number(silver || 0) + Number(cash || 0) + Number(savings || 0) + Number(property || 0);
        const netWealth = totalWealth - Number(debt);
        const nishabMaal = (GOLD_PRICE_PER_GRAM * NISHAB_GOLD_GRAM);
        let wajibZakat = false;
        let zakatAmount = 0;
        if (netWealth >= nishabMaal) {
            wajibZakat = true;
            zakatAmount = netWealth * 0.025; // 2.5%
        }
        return reply.send({
            success: true,
            data: {
                totalWealth,
                netWealth,
                nishabMaal,
                wajibZakat,
                zakatAmount
            }
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function calculateZakatFitrah(request, reply) {
    const { personCount = 1, pricePerKg = 15000 } = request.body; // default 15rb per kg beras
    try {
        const berasPerJiwaKg = 2.5; // 2.5 kg atau 3.5 liter
        const zakatAmount = personCount * berasPerJiwaKg * pricePerKg;
        return reply.send({
            success: true,
            data: {
                personCount,
                pricePerKg,
                zakatAmount
            }
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function calculateZakatPertanian(request, reply) {
    const { harvestAmountKg, irrigationType, pricePerKg } = request.body;
    // irrigationType: 'irigasi' (5%) or 'hujan' (10%)
    try {
        const nishabKg = 653; // 5 Wasaq = ~653 Kg gabah
        let wajibZakat = false;
        let zakatAmount = 0;
        if (harvestAmountKg >= nishabKg) {
            wajibZakat = true;
            const rate = irrigationType === 'irigasi' ? 0.05 : 0.10;
            zakatAmount = harvestAmountKg * pricePerKg * rate;
        }
        return reply.send({
            success: true,
            data: {
                harvestAmountKg,
                nishabKg,
                irrigationType,
                wajibZakat,
                zakatAmount
            }
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
