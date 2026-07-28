-- CreateTable
CREATE TABLE "Workspace" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "planTier" TEXT NOT NULL DEFAULT 'STANDARD',
    "createdBy" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "workspaceId" INTEGER NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "invitedBy" INTEGER,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'OWNER',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "lastLoginAt" TIMESTAMP(3),
    "emailNotifications" BOOLEAN NOT NULL DEFAULT true,
    "totpSecret" TEXT,
    "totpEnabled" BOOLEAN NOT NULL DEFAULT false,
    "totpBackupCodes" TEXT,
    "totpEnabledAt" TIMESTAMP(3),
    "dashboardLayout" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "employeeId" INTEGER,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Department" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "roleDefault" TEXT NOT NULL DEFAULT 'MEDIA_BUYER',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "telegramUserId" TEXT,
    "role" TEXT NOT NULL DEFAULT 'MEDIA_BUYER',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "startDate" TIMESTAMP(3),
    "salaryType" TEXT NOT NULL DEFAULT 'MONTHLY',
    "baseSalary" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "hourlyRate" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "note" TEXT,
    "departmentId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "note" TEXT,
    "ownerEmployeeId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginEmail" (
    "id" SERIAL NOT NULL,
    "loginEmail" TEXT NOT NULL,
    "authuserIndex" TEXT,
    "profileName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "lastSeenAt" TIMESTAMP(3),
    "lastSyncAt" TIMESTAMP(3),
    "extensionDeviceId" TEXT,
    "note" TEXT,
    "ownerEmployeeId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoginEmail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GoogleAdsAccount" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER,
    "cid" TEXT NOT NULL,
    "loginEmailId" INTEGER,
    "projectId" INTEGER,
    "assignedEmployeeId" INTEGER,
    "accountName" TEXT,
    "currency" TEXT,
    "timezone" TEXT,
    "status" TEXT,
    "permissionLevel" TEXT,
    "accountType" TEXT,
    "limitText" TEXT,
    "hiddenLimitAmount" DECIMAL(18,6),
    "currentThresholdAmount" DECIMAL(18,6),
    "balanceAmount" DECIMAL(18,6),
    "totalSpendAmount" DECIMAL(18,6),
    "accountCreatedDate" TEXT,
    "billingDate" TEXT,
    "billingRemainingDays" INTEGER,
    "paymentMethodType" TEXT,
    "paymentMethodLast4" TEXT,
    "paymentStatus" TEXT,
    "paymentThresholdAmount" DECIMAL(18,6),
    "nextPaymentDate" TEXT,
    "lastPaymentDate" TEXT,
    "lastPaymentAmount" DECIMAL(18,6),
    "lastPaymentType" TEXT,
    "paymentDeclinedAt" TEXT,
    "paymentWarning" TEXT,
    "currentMonthNetCost" DECIMAL(18,6),
    "overdueBalanceAmount" DECIMAL(18,6),
    "adsRunningStatus" TEXT,
    "campaignsClicks" INTEGER,
    "campaignsImpressions" INTEGER,
    "campaignsCtr" DECIMAL(10,6),
    "campaignsAvgCpc" DECIMAL(18,6),
    "campaignsCost" DECIMAL(18,6),
    "advertisingDomains" TEXT,
    "computedStatus" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3),
    "note" TEXT,
    "primaryGpmProfileId" INTEGER,
    "businessName" TEXT,
    "addressLines" TEXT,
    "transactions" TEXT,
    "topAds" TEXT,
    "uniqueDomains" TEXT,
    "finalUrls" TEXT,
    "startingBalance" DECIMAL(18,6),
    "spendTotal" DECIMAL(18,6),
    "adjustmentTotal" DECIMAL(18,6),
    "feesTotal" DECIMAL(18,6),
    "paymentsTotal" DECIMAL(18,6),
    "periodYear" INTEGER,
    "periodMonth" INTEGER,
    "convRateUsd" DECIMAL(14,8),
    "minSpendBudget" DECIMAL(18,6),
    "accountAnchorDate" TEXT,
    "primaryAccountType" INTEGER,
    "createdMs" BIGINT,
    "platform" TEXT NOT NULL DEFAULT 'google',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoogleAdsAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "campaignId" TEXT,
    "campaignName" TEXT NOT NULL,
    "status" TEXT,
    "budgetAmount" DECIMAL(18,6),
    "currency" TEXT,
    "clicks" INTEGER,
    "impressions" INTEGER,
    "ctr" DECIMAL(10,6),
    "avgCpc" DECIMAL(18,6),
    "cost" DECIMAL(18,6),
    "actualCost" DECIMAL(18,6),
    "alertStatus" TEXT,
    "lastUpdatedAt" TIMESTAMP(3),
    "finalUrls" TEXT,
    "primaryDomain" TEXT,
    "budgetAmountMicros" BIGINT,
    "biddingStrategyType" TEXT,
    "channelType" TEXT,
    "startDate" TEXT,
    "endDate" TEXT,
    "platform" TEXT NOT NULL DEFAULT 'google',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignDailyMetric" (
    "id" SERIAL NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "clicks" INTEGER,
    "impressions" INTEGER,
    "ctr" DECIMAL(10,6),
    "avgCpc" DECIMAL(18,6),
    "cost" DECIMAL(18,6),
    "actualCost" DECIMAL(18,6),
    "budgetAmount" DECIMAL(18,6),
    "currency" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignDailyMetric_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingSnapshot" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "balanceAmount" DECIMAL(18,6),
    "currentThresholdAmount" DECIMAL(18,6),
    "hiddenLimitAmount" DECIMAL(18,6),
    "totalSpendAmount" DECIMAL(18,6),
    "paymentMethodType" TEXT,
    "paymentMethodLast4" TEXT,
    "paymentStatus" TEXT,
    "billingDate" TEXT,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" SERIAL NOT NULL,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "title" TEXT NOT NULL,
    "message" TEXT,
    "relatedCid" TEXT,
    "relatedCampaignId" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "resolvedBy" TEXT,
    "meta" TEXT,
    "ctaLabel" TEXT,
    "ctaUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExtensionDevice" (
    "id" SERIAL NOT NULL,
    "deviceId" TEXT NOT NULL,
    "deviceToken" TEXT NOT NULL,
    "extensionVersion" TEXT,
    "gpmProfileName" TEXT,
    "gpmProfileId" TEXT,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "registeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExtensionDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TelegramConfig" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'DEFAULT',
    "botToken" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "projectId" INTEGER,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelegramConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TelegramMessageLog" (
    "id" SERIAL NOT NULL,
    "alertId" INTEGER,
    "chatId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SENT',
    "errorMessage" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TelegramMessageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Task" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'TODO',
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "assignedEmployeeId" INTEGER,
    "relatedCid" TEXT,
    "relatedCampaignId" INTEGER,
    "dueDate" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Goal" (
    "id" SERIAL NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "period" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "targetValue" DECIMAL(18,6) NOT NULL,
    "unit" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Goal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendanceRecord" (
    "id" SERIAL NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "checkInAt" TIMESTAMP(3),
    "checkOutAt" TIMESTAMP(3),
    "hoursWorked" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PRESENT',
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttendanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payroll" (
    "id" SERIAL NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "period" TEXT NOT NULL,
    "salaryType" TEXT NOT NULL DEFAULT 'MONTHLY',
    "baseSalary" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "workedHours" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "expectedHours" DECIMAL(10,4) NOT NULL DEFAULT 0,
    "hourlyRate" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "bonus" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "deduction" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "totalPay" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "note" TEXT,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "paidBy" TEXT,

    CONSTRAINT "Payroll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Badge" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "points" INTEGER NOT NULL DEFAULT 50,
    "rarity" TEXT NOT NULL DEFAULT 'COMMON',
    "autoRule" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Badge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeBadge" (
    "id" SERIAL NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "badgeId" INTEGER NOT NULL,
    "awardedById" INTEGER,
    "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "EmployeeBadge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "XpLog" (
    "id" SERIAL NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "points" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "refType" TEXT,
    "refId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "XpLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "weight" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeePermission" (
    "id" SERIAL NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "permissionKey" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DepartmentPermission" (
    "id" SERIAL NOT NULL,
    "departmentId" INTEGER NOT NULL,
    "permissionKey" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DepartmentPermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApiKey" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "scopes" TEXT NOT NULL,
    "createdBy" INTEGER,
    "lastUsedAt" TIMESTAMP(3),
    "lastUsedIp" TEXT,
    "expiresAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Webhook" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "events" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" INTEGER,
    "lastDeliveryAt" TIMESTAMP(3),
    "lastStatus" TEXT,
    "totalSent" INTEGER NOT NULL DEFAULT 0,
    "totalFailed" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Webhook_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookDelivery" (
    "id" SERIAL NOT NULL,
    "webhookId" INTEGER NOT NULL,
    "event" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "httpStatus" INTEGER,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "responseBody" TEXT,
    "errorMessage" TEXT,
    "deliveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduledReport" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "cron" TEXT NOT NULL,
    "channels" TEXT NOT NULL,
    "recipients" TEXT NOT NULL,
    "filters" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastRunAt" TIMESTAMP(3),
    "lastRunStatus" TEXT,
    "lastRunError" TEXT,
    "nextDueAt" TIMESTAMP(3),
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScheduledReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReportRun" (
    "id" SERIAL NOT NULL,
    "reportId" INTEGER,
    "reportName" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "emailsSent" INTEGER NOT NULL DEFAULT 0,
    "telegramSent" INTEGER NOT NULL DEFAULT 0,
    "inappSent" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "htmlPreview" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReportRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoginAttempt" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "success" BOOLEAN NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeviceCommand" (
    "id" SERIAL NOT NULL,
    "deviceId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "issuedBy" INTEGER,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deliveredAt" TIMESTAMP(3),
    "ackedAt" TIMESTAMP(3),
    "result" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeviceCommand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnomalyBaseline" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "metric" TEXT NOT NULL,
    "windowDays" INTEGER NOT NULL DEFAULT 14,
    "mean" DECIMAL(18,6) NOT NULL,
    "stddev" DECIMAL(18,6) NOT NULL,
    "sampleCount" INTEGER NOT NULL,
    "minValue" DECIMAL(18,6) NOT NULL,
    "maxValue" DECIMAL(18,6) NOT NULL,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnomalyBaseline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchHistory" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "query" TEXT NOT NULL,
    "category" TEXT,
    "hitCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnomalyDetection" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "cid" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "observedValue" DECIMAL(18,6) NOT NULL,
    "baselineMean" DECIMAL(18,6) NOT NULL,
    "baselineStddev" DECIMAL(18,6) NOT NULL,
    "zScore" DECIMAL(10,4) NOT NULL,
    "severity" TEXT NOT NULL,
    "alertId" INTEGER,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metricDate" TEXT NOT NULL,

    CONSTRAINT "AnomalyDetection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'INFO',
    "title" TEXT NOT NULL,
    "body" TEXT,
    "link" TEXT,
    "refType" TEXT,
    "refId" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "emailSent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiInsight" (
    "id" SERIAL NOT NULL,
    "cid" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "recommendation" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'INFO',
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "tokensIn" INTEGER NOT NULL DEFAULT 0,
    "tokensOut" INTEGER NOT NULL DEFAULT 0,
    "promptHash" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiInsight_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "userEmail" TEXT,
    "action" TEXT NOT NULL,
    "target" TEXT,
    "targetId" TEXT,
    "metaJson" TEXT,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyncLog" (
    "id" SERIAL NOT NULL,
    "deviceId" TEXT,
    "cid" TEXT,
    "endpoint" TEXT,
    "source" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OK',
    "recordsReceived" INTEGER NOT NULL DEFAULT 0,
    "durationMs" INTEGER,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SyncLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GpmProfile" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER,
    "profileName" TEXT NOT NULL,
    "gpmProfileId" TEXT,
    "gpmVersion" TEXT NOT NULL,
    "ownerEmployeeId" INTEGER,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "lastSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GpmProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GpmProfileAccountLink" (
    "id" SERIAL NOT NULL,
    "gpmProfileId" INTEGER NOT NULL,
    "googleAdsAccountId" INTEGER NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "timesSeen" INTEGER NOT NULL DEFAULT 1,
    "confidence" TEXT NOT NULL DEFAULT 'HIGH',
    "confirmedAt" TIMESTAMP(3),
    "confirmedById" INTEGER,

    CONSTRAINT "GpmProfileAccountLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AffiliateOffer" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER,
    "offerName" TEXT NOT NULL,
    "affiliateNetwork" TEXT,
    "landingDomain" TEXT NOT NULL,
    "defaultCurrency" TEXT NOT NULL DEFAULT 'USD',
    "payoutModel" TEXT NOT NULL DEFAULT 'CPA',
    "payoutAmount" DECIMAL(18,6),
    "payoutPct" DECIMAL(8,4),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AffiliateOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommissionEntry" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER,
    "affiliateOfferId" INTEGER NOT NULL,
    "entryDate" TEXT NOT NULL,
    "grossAmount" DECIMAL(18,6) NOT NULL,
    "currency" TEXT NOT NULL,
    "matchedCid" TEXT,
    "matchedCampaignId" INTEGER,
    "importSource" TEXT NOT NULL,
    "importBatchId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommissionEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignOfferMap" (
    "id" SERIAL NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "affiliateOfferId" INTEGER NOT NULL,
    "matchConfidence" INTEGER NOT NULL DEFAULT 100,
    "matchSource" TEXT NOT NULL DEFAULT 'auto',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignOfferMap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyRollup" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "gpmProfileId" INTEGER,
    "employeeId" INTEGER,
    "currency" TEXT NOT NULL,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "cost" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "costUsd" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "activeCampaigns" INTEGER NOT NULL DEFAULT 0,
    "activeAlerts" INTEGER NOT NULL DEFAULT 0,
    "commissionAmount" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "commissionUsd" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailyRollup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyRollupByOffer" (
    "id" SERIAL NOT NULL,
    "workspaceId" INTEGER NOT NULL,
    "date" TEXT NOT NULL,
    "affiliateOfferId" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "cost" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "costUsd" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "commissionAmount" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "commissionUsd" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "roi" DECIMAL(12,6),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailyRollupByOffer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Workspace_slug_key" ON "Workspace"("slug");

-- CreateIndex
CREATE INDEX "Membership_workspaceId_idx" ON "Membership"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_userId_workspaceId_key" ON "Membership"("userId", "workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_employeeId_key" ON "User"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Department_name_key" ON "Department"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Department_code_key" ON "Department"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_email_key" ON "Employee"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Project_code_key" ON "Project"("code");

-- CreateIndex
CREATE UNIQUE INDEX "LoginEmail_loginEmail_key" ON "LoginEmail"("loginEmail");

-- CreateIndex
CREATE UNIQUE INDEX "GoogleAdsAccount_cid_key" ON "GoogleAdsAccount"("cid");

-- CreateIndex
CREATE INDEX "GoogleAdsAccount_workspaceId_primaryGpmProfileId_idx" ON "GoogleAdsAccount"("workspaceId", "primaryGpmProfileId");

-- CreateIndex
CREATE INDEX "GoogleAdsAccount_workspaceId_assignedEmployeeId_idx" ON "GoogleAdsAccount"("workspaceId", "assignedEmployeeId");

-- CreateIndex
CREATE INDEX "GoogleAdsAccount_platform_idx" ON "GoogleAdsAccount"("platform");

-- CreateIndex
CREATE INDEX "Campaign_primaryDomain_idx" ON "Campaign"("primaryDomain");

-- CreateIndex
CREATE INDEX "Campaign_accountId_status_idx" ON "Campaign"("accountId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Campaign_accountId_campaignName_key" ON "Campaign"("accountId", "campaignName");

-- CreateIndex
CREATE INDEX "CampaignDailyMetric_date_idx" ON "CampaignDailyMetric"("date");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignDailyMetric_campaignId_date_key" ON "CampaignDailyMetric"("campaignId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ExtensionDevice_deviceId_key" ON "ExtensionDevice"("deviceId");

-- CreateIndex
CREATE INDEX "Task_status_idx" ON "Task"("status");

-- CreateIndex
CREATE INDEX "Task_assignedEmployeeId_idx" ON "Task"("assignedEmployeeId");

-- CreateIndex
CREATE INDEX "Task_relatedCid_idx" ON "Task"("relatedCid");

-- CreateIndex
CREATE INDEX "Goal_period_idx" ON "Goal"("period");

-- CreateIndex
CREATE UNIQUE INDEX "Goal_employeeId_period_type_key" ON "Goal"("employeeId", "period", "type");

-- CreateIndex
CREATE INDEX "AttendanceRecord_date_idx" ON "AttendanceRecord"("date");

-- CreateIndex
CREATE UNIQUE INDEX "AttendanceRecord_employeeId_date_key" ON "AttendanceRecord"("employeeId", "date");

-- CreateIndex
CREATE INDEX "Payroll_period_idx" ON "Payroll"("period");

-- CreateIndex
CREATE INDEX "Payroll_status_idx" ON "Payroll"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Payroll_employeeId_period_key" ON "Payroll"("employeeId", "period");

-- CreateIndex
CREATE UNIQUE INDEX "Badge_key_key" ON "Badge"("key");

-- CreateIndex
CREATE INDEX "EmployeeBadge_employeeId_idx" ON "EmployeeBadge"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeBadge_employeeId_badgeId_key" ON "EmployeeBadge"("employeeId", "badgeId");

-- CreateIndex
CREATE INDEX "XpLog_employeeId_createdAt_idx" ON "XpLog"("employeeId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_key_key" ON "Permission"("key");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeePermission_employeeId_permissionKey_key" ON "EmployeePermission"("employeeId", "permissionKey");

-- CreateIndex
CREATE UNIQUE INDEX "DepartmentPermission_departmentId_permissionKey_key" ON "DepartmentPermission"("departmentId", "permissionKey");

-- CreateIndex
CREATE UNIQUE INDEX "ApiKey_prefix_key" ON "ApiKey"("prefix");

-- CreateIndex
CREATE UNIQUE INDEX "ApiKey_hash_key" ON "ApiKey"("hash");

-- CreateIndex
CREATE INDEX "ApiKey_status_idx" ON "ApiKey"("status");

-- CreateIndex
CREATE INDEX "Webhook_active_idx" ON "Webhook"("active");

-- CreateIndex
CREATE INDEX "WebhookDelivery_webhookId_deliveredAt_idx" ON "WebhookDelivery"("webhookId", "deliveredAt");

-- CreateIndex
CREATE INDEX "ScheduledReport_enabled_nextDueAt_idx" ON "ScheduledReport"("enabled", "nextDueAt");

-- CreateIndex
CREATE INDEX "ReportRun_reportId_createdAt_idx" ON "ReportRun"("reportId", "createdAt");

-- CreateIndex
CREATE INDEX "LoginAttempt_email_createdAt_idx" ON "LoginAttempt"("email", "createdAt");

-- CreateIndex
CREATE INDEX "LoginAttempt_ip_createdAt_idx" ON "LoginAttempt"("ip", "createdAt");

-- CreateIndex
CREATE INDEX "DeviceCommand_deviceId_status_idx" ON "DeviceCommand"("deviceId", "status");

-- CreateIndex
CREATE INDEX "DeviceCommand_issuedAt_idx" ON "DeviceCommand"("issuedAt");

-- CreateIndex
CREATE INDEX "AnomalyBaseline_accountId_idx" ON "AnomalyBaseline"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "AnomalyBaseline_accountId_metric_key" ON "AnomalyBaseline"("accountId", "metric");

-- CreateIndex
CREATE INDEX "SearchHistory_userId_createdAt_idx" ON "SearchHistory"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "AnomalyDetection_accountId_detectedAt_idx" ON "AnomalyDetection"("accountId", "detectedAt");

-- CreateIndex
CREATE INDEX "AnomalyDetection_metricDate_idx" ON "AnomalyDetection"("metricDate");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_idx" ON "Notification"("userId", "isRead");

-- CreateIndex
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");

-- CreateIndex
CREATE INDEX "AiInsight_cid_idx" ON "AiInsight"("cid");

-- CreateIndex
CREATE INDEX "AiInsight_createdAt_idx" ON "AiInsight"("createdAt");

-- CreateIndex
CREATE INDEX "AiInsight_kind_idx" ON "AiInsight"("kind");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "GpmProfile_profileName_key" ON "GpmProfile"("profileName");

-- CreateIndex
CREATE INDEX "GpmProfile_workspaceId_status_idx" ON "GpmProfile"("workspaceId", "status");

-- CreateIndex
CREATE INDEX "GpmProfile_ownerEmployeeId_idx" ON "GpmProfile"("ownerEmployeeId");

-- CreateIndex
CREATE INDEX "GpmProfileAccountLink_googleAdsAccountId_idx" ON "GpmProfileAccountLink"("googleAdsAccountId");

-- CreateIndex
CREATE INDEX "GpmProfileAccountLink_confidence_idx" ON "GpmProfileAccountLink"("confidence");

-- CreateIndex
CREATE UNIQUE INDEX "GpmProfileAccountLink_gpmProfileId_googleAdsAccountId_key" ON "GpmProfileAccountLink"("gpmProfileId", "googleAdsAccountId");

-- CreateIndex
CREATE INDEX "AffiliateOffer_landingDomain_idx" ON "AffiliateOffer"("landingDomain");

-- CreateIndex
CREATE UNIQUE INDEX "AffiliateOffer_workspaceId_offerName_key" ON "AffiliateOffer"("workspaceId", "offerName");

-- CreateIndex
CREATE INDEX "CommissionEntry_workspaceId_entryDate_idx" ON "CommissionEntry"("workspaceId", "entryDate");

-- CreateIndex
CREATE INDEX "CommissionEntry_affiliateOfferId_entryDate_idx" ON "CommissionEntry"("affiliateOfferId", "entryDate");

-- CreateIndex
CREATE INDEX "CommissionEntry_matchedCid_idx" ON "CommissionEntry"("matchedCid");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignOfferMap_campaignId_key" ON "CampaignOfferMap"("campaignId");

-- CreateIndex
CREATE INDEX "CampaignOfferMap_affiliateOfferId_idx" ON "CampaignOfferMap"("affiliateOfferId");

-- CreateIndex
CREATE INDEX "DailyRollup_workspaceId_date_idx" ON "DailyRollup"("workspaceId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "DailyRollup_workspaceId_date_gpmProfileId_employeeId_curren_key" ON "DailyRollup"("workspaceId", "date", "gpmProfileId", "employeeId", "currency");

-- CreateIndex
CREATE INDEX "DailyRollupByOffer_affiliateOfferId_date_idx" ON "DailyRollupByOffer"("affiliateOfferId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "DailyRollupByOffer_workspaceId_date_affiliateOfferId_curren_key" ON "DailyRollupByOffer"("workspaceId", "date", "affiliateOfferId", "currency");

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_ownerEmployeeId_fkey" FOREIGN KEY ("ownerEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoginEmail" ADD CONSTRAINT "LoginEmail_ownerEmployeeId_fkey" FOREIGN KEY ("ownerEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoogleAdsAccount" ADD CONSTRAINT "GoogleAdsAccount_loginEmailId_fkey" FOREIGN KEY ("loginEmailId") REFERENCES "LoginEmail"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoogleAdsAccount" ADD CONSTRAINT "GoogleAdsAccount_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoogleAdsAccount" ADD CONSTRAINT "GoogleAdsAccount_assignedEmployeeId_fkey" FOREIGN KEY ("assignedEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GoogleAdsAccount" ADD CONSTRAINT "GoogleAdsAccount_primaryGpmProfileId_fkey" FOREIGN KEY ("primaryGpmProfileId") REFERENCES "GpmProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignDailyMetric" ADD CONSTRAINT "CampaignDailyMetric_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BillingSnapshot" ADD CONSTRAINT "BillingSnapshot_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_assignedEmployeeId_fkey" FOREIGN KEY ("assignedEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Goal" ADD CONSTRAINT "Goal_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttendanceRecord" ADD CONSTRAINT "AttendanceRecord_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payroll" ADD CONSTRAINT "Payroll_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBadge" ADD CONSTRAINT "EmployeeBadge_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBadge" ADD CONSTRAINT "EmployeeBadge_badgeId_fkey" FOREIGN KEY ("badgeId") REFERENCES "Badge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "XpLog" ADD CONSTRAINT "XpLog_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePermission" ADD CONSTRAINT "EmployeePermission_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DepartmentPermission" ADD CONSTRAINT "DepartmentPermission_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebhookDelivery" ADD CONSTRAINT "WebhookDelivery_webhookId_fkey" FOREIGN KEY ("webhookId") REFERENCES "Webhook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GpmProfile" ADD CONSTRAINT "GpmProfile_ownerEmployeeId_fkey" FOREIGN KEY ("ownerEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GpmProfileAccountLink" ADD CONSTRAINT "GpmProfileAccountLink_gpmProfileId_fkey" FOREIGN KEY ("gpmProfileId") REFERENCES "GpmProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GpmProfileAccountLink" ADD CONSTRAINT "GpmProfileAccountLink_googleAdsAccountId_fkey" FOREIGN KEY ("googleAdsAccountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommissionEntry" ADD CONSTRAINT "CommissionEntry_affiliateOfferId_fkey" FOREIGN KEY ("affiliateOfferId") REFERENCES "AffiliateOffer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignOfferMap" ADD CONSTRAINT "CampaignOfferMap_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignOfferMap" ADD CONSTRAINT "CampaignOfferMap_affiliateOfferId_fkey" FOREIGN KEY ("affiliateOfferId") REFERENCES "AffiliateOffer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
