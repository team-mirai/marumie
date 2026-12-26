#!/usr/bin/env node

const [, , organizationSlug, countArg] = process.argv;
const transactionCount = Number(countArg);
if (!organizationSlug || !Number.isInteger(transactionCount) || transactionCount < 0) {
	console.error(
		"usage: node scripts/generate-sync-import-fixture.mjs <organizationSlug> <取引件数>",
	);
	process.exit(2);
}

const now = new Date().toISOString();
const partyCount = Math.max(1, Math.floor(transactionCount / 10));

function buildTransaction(index) {
	const isIncome = index % 3 === 0;
	const partyIndex = index % partyCount;
	const amount = `${(index % 100000) + 1000}.00`;
	const month = String((index % 12) + 1).padStart(2, "0");
	const day = String((index % 28) + 1).padStart(2, "0");
	return {
		transactionNo: `fixture-${index + 1}`,
		transactionDate: `2025-${month}-${day}`,
		financialYear: 2025,
		transactionType: isIncome ? "income" : "expense",
		debitAccount: isIncome ? "普通預金" : "備品・消耗品費",
		debitSubAccount: null,
		debitDepartment: null,
		debitPartner: isIncome ? null : `取引先${partyIndex}`,
		debitTaxCategory: isIncome ? null : "課税仕入 10%",
		debitAmount: amount,
		creditAccount: isIncome ? "個人からの寄附" : "普通預金",
		creditSubAccount: null,
		creditDepartment: null,
		creditPartner: isIncome ? `寄付者${partyIndex}` : null,
		creditTaxCategory: null,
		creditAmount: amount,
		description: `動作確認用の取引 ${index + 1}`,
		memo: null,
		friendlyCategory: null,
		categoryKey: isIncome ? "individual-donations" : "equipment-supplies",
		label: "",
		hash: "",
		isGrantExpenditure: false,
		createdAt: now,
		updatedAt: now,
		counterpart: isIncome
			? null
			: {
					name: `動作確認用取引先${partyIndex}`,
					postalCode: "1000001",
					address: `東京都千代田区千代田${partyIndex}`,
				},
		donor: isIncome
			? {
					donorType: "individual",
					name: `動作確認用寄付者${partyIndex}`,
					address: `東京都千代田区千代田${partyIndex}`,
					occupation: "会社員",
				}
			: null,
	};
}

const transactions = Array.from({ length: transactionCount }, (_, index) =>
	buildTransaction(index),
);
const counterparts = new Set(
	transactions.filter((t) => t.counterpart).map((t) => t.counterpart.name),
);
const donors = new Set(transactions.filter((t) => t.donor).map((t) => t.donor.name));

const file = {
	meta: {
		formatVersion: 1,
		exportedAt: now,
		sourceEnvironment: "fixture",
		latestMigrationName: null,
		organizationSlug,
		counts: {
			transactions: transactions.length,
			counterparts: counterparts.size,
			donors: donors.size,
			balanceSnapshots: 1,
			organizationReportProfiles: 1,
		},
	},
	transactions,
	balanceSnapshots: [
		{ snapshotDate: "2025-12-31", balance: "1234567.00", createdAt: now, updatedAt: now },
	],
	organizationReportProfiles: [
		{
			financialYear: 2025,
			officialName: "動作確認用の政治団体",
			officialNameKana: "どうさかくにんようのせいじだんたい",
			officeAddress: "東京都千代田区千代田1-1",
			officeAddressBuilding: null,
			details: {},
			createdAt: now,
			updatedAt: now,
		},
	],
};

process.stdout.write(JSON.stringify(file, null, 2));
