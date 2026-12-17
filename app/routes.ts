import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/member.tsx"), route("members/:id", "routes/memberRecord.tsx"), route("userLogin", "routes/logins/userLogin.tsx"), route("loginSelection", "routes/logins/loginSelection.tsx"),
  route("memberLogin", "routes/logins/memberLogin.tsx"), route("users", "routes/user.tsx"), route("communication-mails", "routes/communication/mail.tsx"),
  route("branchLogin", "routes/logins/branchLogin.tsx"), route("universiteLogin", "routes/logins/universityBranchLogin.tsx"),
  route("member-for-memberUser", "routes/memberForMemberUser.tsx"), route("communication-sms", "routes/communication/sms.tsx"),
  route("projects", "routes/project.tsx"), route("finances", "routes/finance.tsx"),
  route("meetings", "routes/meeting.tsx"), route("vehicles", "routes/vehicle/vehicle.tsx"), route("vehicleDeposits", "routes/vehicle/vehicleDeposits.tsx"),
  route("communication-automaticSmsManagement", "routes/communication/automaticSmsManagement.tsx"),  route("communication-automaticMailManagement", "routes/communication/automaticMailManagement.tsx"),
  route("branches", "routes/branch.tsx"), route("branches/:id", "routes/branchDetail.tsx"), route("branch-settings", "routes/branchSettings.tsx"),
  // Üniversite Birimi (yetki: backend OrganizationController + teşkilat kapsamı)
  route("university-hq", "routes/university/hq.tsx"), route("university-management", "routes/university/management.tsx"),
  route("university-members", "routes/university/members.tsx"), route("university-alumni", "routes/university/alumni.tsx"),
  route("university-structure", "routes/university/structure.tsx"), route("university-departments", "routes/university/departments.tsx"),
  route("university-units/:id", "routes/university/unit.tsx"), route("university-branches", "routes/universityBranch.tsx"), route("settings-userDuty", "routes/settings/userDuty.tsx"),
  route("settings-meetingType", "routes/settings/meetingType.tsx"), route("memberCreate", "routes/memberCreate.tsx"),
  route("documentTrackings", "routes/documentTracking.tsx"), route("phoneCallTrackings", "routes/phoneCallTracking.tsx"), route("privacyPolicy", "routes/privacyPolicy.tsx"),
  // Rapor Yönetimi: görev raporları (yetki: backend ReportController, "report" modülü)
  route("report-branch", "routes/reports/branchReport.tsx"), route("report-university", "routes/reports/universityReport.tsx"),
  route("report-member", "routes/reports/memberReport.tsx"), route("report-user", "routes/reports/userReport.tsx"),
  // Yeni finans modülü
  route("finance-overview", "routes/finance/overview.tsx"), route("finance-incomes", "routes/finance/incomes.tsx"),
  route("finance-expenses", "routes/finance/expenses.tsx"), route("finance-accounts", "routes/finance/accounts.tsx"),
  route("finance-settings", "routes/finance/settings.tsx"), route("finance-ledger", "routes/finance/ledger.tsx"),
  route("finance-openitems", "routes/finance/openItems.tsx"), route("member-finance", "routes/finance/memberFinance.tsx"),
  // Üye paneli: yalnızca giriş yapan üyenin finans kayıtları (yetki: backend MemberFinanceController)
  route("my-finance", "routes/finance/myFinance.tsx"),
    // Stok ve Depo Yönetimi (yetki: backend StockManagementController + depo kapsamı)
  route("stock-warehouses", "routes/inventory/warehouses.tsx"), route("stock-warehouses/:id", "routes/inventory/warehouseDetail.tsx"),
  route("stock-items", "routes/inventory/items.tsx"), route("stock-items/:id", "routes/inventory/itemCard.tsx"),
  route("stock-status", "routes/inventory/stockStatus.tsx"), route("stock-movements", "routes/inventory/movements.tsx"),
  route("stock-documents/:id", "routes/inventory/documentDetail.tsx"), route("stock-loans", "routes/inventory/loans.tsx"),
  route("stock-reports", "routes/inventory/reports.tsx"), route("stock-consumption", "routes/inventory/consumption.tsx"),
  // Ürün talepleri: talep eden (temsilcilik / üniversite paneli) ve Gelen Talepler (stok yetkilisi)
  route("requestStocks", "routes/inventory/myRequests.tsx"), route("stock-requests", "routes/inventory/requests.tsx"),
  // Duyurular: üye paneli listeler (il filtresi); diğer paneller "announcement" modülü ile yönetir (yetki: backend AnnouncementController)
  route("announcements", "routes/announcement.tsx"),
] satisfies RouteConfig;

