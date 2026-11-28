"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  Loader2,
  Users,
  X,
  Download,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

interface User {
  id: string;
  name: string;
  email: string;
  password: string;
  phone: string;
  employeeId: string;
  department: string;
  branch: string;
  address: string;
  role: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

const ROLES = ["Admin", "User"];
const STATUSES = ["Active", "Inactive", "Suspended"];
const DEPARTMENTS = [
  "Information Technology",
  "Accounts & Finance",
  "Human Resource",
  "Marketing",
  "Operations",
  "Procurement",
  "Administration",
  "Internal Audit",
  "Legal & Compliance",
  "Business Development",
];
const BRANCHES = [
  "Head Office",
  "Dhanmondi Branch",
  "Gulshan Branch",
  "Uttara Branch",
  "Chittagong Branch",
  "Sylhet Branch",
  "Rajshahi Branch",
  "Khulna Branch",
];
const ADDRESSES = [
  "Dhaka",
  "Chittagong",
  "Sylhet",
  "Rajshahi",
  "Khulna",
  "Barishal",
  "Rangpur",
  "Mymensingh",
  "Gazipur",
  "Narayanganj",
];

const emptyUser = (): User => ({
  id: "",
  name: "",
  email: "",
  password: "123456",
  phone: "",
  employeeId: "",
  department: "",
  branch: "",
  address: "",
  role: "User",
  status: "Active",
  createdAt: "",
  updatedAt: "",
});

export default function UserManagement() {
  const { toast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterRole, setFilterRole] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");
  const [loading, setLoading] = useState(false);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User>(emptyUser());

  // Dropdown options loaded from DB (admin-managed via Department / Branch / Address tabs).
  // Fall back to hardcoded defaults only when the DB has no options yet.
  const [departmentOptions, setDepartmentOptions] = useState<string[]>(DEPARTMENTS);
  const [branchOptions, setBranchOptions] = useState<string[]>(BRANCHES);
  const [addressOptions, setAddressOptions] = useState<string[]>(ADDRESSES);

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const [deptRes, branchRes, addressRes] = await Promise.all([
          fetch("/api/dropdown-options?type=department"),
          fetch("/api/dropdown-options?type=branch"),
          fetch("/api/dropdown-options?type=address"),
        ]);
        if (deptRes.ok) {
          const depts: { id: string; value: string }[] = await deptRes.json();
          if (Array.isArray(depts) && depts.length > 0) setDepartmentOptions(depts.map((d) => d.value));
        }
        if (branchRes.ok) {
          const branches: { id: string; value: string }[] = await branchRes.json();
          if (Array.isArray(branches) && branches.length > 0) setBranchOptions(branches.map((b) => b.value));
        }
        if (addressRes.ok) {
          const addresses: { id: string; value: string }[] = await addressRes.json();
          if (Array.isArray(addresses) && addresses.length > 0) setAddressOptions(addresses.map((a) => a.value));
        }
      } catch { /* keep hardcoded defaults */ }
    };
    loadOptions();
  }, []);

  // Delete dialog
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // Export / Import
  const [importing, setImporting] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<User[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExport = async () => {
    try {
      const res = await fetch("/api/users");
      if (!res.ok) throw new Error("Failed to fetch users");
      const allUsers: User[] = await res.json();
      // Strip server-generated fields; keep only editable user data
      const exportData = allUsers.map((u) => ({
        name: u.name,
        email: u.email,
        password: u.password || "123456",
        phone: u.phone || "",
        employeeId: u.employeeId || "",
        department: u.department || "",
        branch: u.branch || "",
        address: u.address || "",
        role: u.role || "User",
        status: u.status || "Active",
      }));
      const json = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          app: "ASR GROUP — Equipment Requisition System",
          count: exportData.length,
          users: exportData,
        },
        null,
        2
      );
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `asr-users-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({
        title: "Export Complete",
        description: `${exportData.length} user(s) exported to JSON.`,
      });
    } catch {
      toast({
        title: "Export Failed",
        description: "Could not export users.",
        variant: "destructive",
      });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      // Accept either { users: [...] } or a raw array
      const list: User[] = Array.isArray(parsed) ? parsed : parsed.users;
      if (!Array.isArray(list) || list.length === 0) {
        toast({
          title: "Import Failed",
          description: "JSON does not contain a valid users array.",
          variant: "destructive",
        });
        e.target.value = "";
        return;
      }
      // Normalize each entry to a valid User shape
      const normalized = list.map((u) => ({
        id: "",
        name: (u.name || "").toString().trim(),
        email: (u.email || "").toString().trim(),
        password: u.password || "123456",
        phone: u.phone || "",
        employeeId: u.employeeId || "",
        department: u.department || "",
        branch: u.branch || "",
        address: u.address || "",
        role: u.role || "User",
        status: u.status || "Active",
        createdAt: "",
        updatedAt: "",
      }));
      // Basic validation
      const invalid = normalized.filter((u) => !u.name || !u.email);
      if (invalid.length > 0) {
        toast({
          title: "Import Failed",
          description: `${invalid.length} row(s) missing required name/email.`,
          variant: "destructive",
        });
        e.target.value = "";
        return;
      }
      setImportPreview(normalized);
      setImportDialogOpen(true);
    } catch {
      toast({
        title: "Import Failed",
        description: "Could not parse JSON file.",
        variant: "destructive",
      });
    }
    e.target.value = "";
  };

  const handleConfirmImport = async () => {
    if (importPreview.length === 0) return;
    setImporting(true);
    let created = 0;
    let skipped = 0;
    let failed = 0;
    try {
      for (const u of importPreview) {
        try {
          const res = await fetch("/api/users", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: u.name,
              email: u.email,
              password: u.password,
              phone: u.phone,
              employeeId: u.employeeId,
              department: u.department,
              branch: u.branch,
              address: u.address,
              role: u.role,
              status: u.status,
            }),
          });
          if (res.ok) {
            created += 1;
          } else if (res.status === 500) {
            // Most likely unique constraint on email
            skipped += 1;
          } else {
            failed += 1;
          }
        } catch {
          failed += 1;
        }
      }
      toast({
        title: "Import Complete",
        description: `Created: ${created} · Skipped (existing): ${skipped} · Failed: ${failed}`,
      });
      setImportDialogOpen(false);
      setImportPreview([]);
      fetchUsers();
    } catch {
      toast({
        title: "Import Error",
        description: "Unexpected error during import.",
        variant: "destructive",
      });
    }
    setImporting(false);
  };

  const fetchUsers = async () => {
    try {
      const params = new URLSearchParams();
      if (searchTerm) params.set("search", searchTerm);
      if (filterRole !== "All") params.set("role", filterRole);
      if (filterStatus !== "All") params.set("status", filterStatus);
      const res = await fetch(`/api/users?${params.toString()}`);
      const data = await res.json();
      setUsers(data);
    } catch {
      toast({ title: "Error", description: "Failed to load users", variant: "destructive" });
    }
  };

  useEffect(() => { fetchUsers(); }, [searchTerm, filterRole, filterStatus]);

  const handleNew = () => {
    setCurrentUser(emptyUser());
    setEditId(null);
    setShowForm(true);
  };

  const handleEdit = (user: User) => {
    setCurrentUser({ ...user });
    setEditId(user.id);
    setShowForm(true);
  };

  const handleView = (user: User) => {
    setCurrentUser({ ...user });
    setEditId(user.id);
    setShowForm(false);
  };

  const handleSave = async () => {
    if (!currentUser.name.trim() || !currentUser.email.trim()) {
      toast({ title: "Validation", description: "Name and Email are required", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      if (editId) {
        await fetch(`/api/users/${editId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(currentUser),
        });
        toast({ title: "Success", description: "User updated successfully" });
      } else {
        await fetch("/api/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(currentUser),
        });
        toast({ title: "Success", description: "User created successfully" });
      }
      setShowForm(false);
      setEditId(null);
      fetchUsers();
    } catch {
      toast({ title: "Error", description: "Failed to save user", variant: "destructive" });
    }
    setLoading(false);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    setLoading(true);
    try {
      await fetch(`/api/users/${deleteId}`, { method: "DELETE" });
      toast({ title: "Success", description: "User deleted successfully" });
      setDeleteDialogOpen(false);
      setDeleteId(null);
      fetchUsers();
    } catch {
      toast({ title: "Error", description: "Failed to delete user", variant: "destructive" });
    }
    setLoading(false);
  };

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      Active: "bg-green-100 text-green-800 border-green-300",
      Inactive: "bg-yellow-100 text-yellow-800 border-yellow-300",
      Suspended: "bg-red-100 text-red-800 border-red-300",
    };
    return colors[status] || "bg-slate-100 text-slate-800 border-slate-300";
  };

  const getRoleBadge = (role: string) => {
    const colors: Record<string, string> = {
      Admin: "bg-purple-100 text-purple-800 border-purple-300",
      Manager: "bg-blue-100 text-blue-800 border-blue-300",
      User: "bg-slate-100 text-slate-800 border-slate-300",
    };
    return colors[role] || "bg-slate-100 text-slate-800 border-slate-300";
  };

  // =================== FORM VIEW ===================
  if (editId !== null || showForm) {
    const isEditing = showForm;
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
        <div className="bg-white border-b shadow-sm">
          <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="sm" onClick={() => { setShowForm(false); setEditId(null); }} className="gap-1">
                <X className="w-4 h-4" /> Back
              </Button>
              <h2 className="text-sm font-semibold text-slate-700">
                {isEditing ? (editId ? "Edit User" : "New User") : "View User"}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {isEditing && (
                <Button onClick={handleSave} disabled={loading} className="bg-slate-800 hover:bg-slate-700 gap-2">
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Save
                </Button>
              )}
              {!isEditing && editId && (
                <Button onClick={() => { setEditId(currentUser.id); setShowForm(true); }} className="gap-2 bg-blue-600 hover:bg-blue-500">
                  <Edit3 className="w-4 h-4" /> Edit
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="max-w-3xl mx-auto px-4 py-6">
          <Card className="shadow-md border-slate-300">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center">
                  <Users className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-lg font-bold text-slate-800">User Information</h1>
                  <p className="text-xs text-slate-500">Fill in the user details below</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Name */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Full Name *</label>
                  {isEditing ? (
                    <Input value={currentUser.name} onChange={(e) => setCurrentUser({ ...currentUser, name: e.target.value })} className="mt-1" placeholder="Enter full name" />
                  ) : (
                    <p className="mt-1 text-sm font-medium text-slate-800">{currentUser.name}</p>
                  )}
                </div>

                {/* Email */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Email *</label>
                  {isEditing ? (
                    <Input type="email" value={currentUser.email} onChange={(e) => setCurrentUser({ ...currentUser, email: e.target.value })} className="mt-1" placeholder="Enter email address" />
                  ) : (
                    <p className="mt-1 text-sm font-medium text-slate-800">{currentUser.email}</p>
                  )}
                </div>

                {/* Password */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Password</label>
                  {isEditing ? (
                    <Input type="text" value={currentUser.password} onChange={(e) => setCurrentUser({ ...currentUser, password: e.target.value })} className="mt-1" placeholder="Enter password (default: 123456)" />
                  ) : (
                    <p className="mt-1 text-sm text-slate-800">••••••</p>
                  )}
                </div>

                {/* Phone */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Phone</label>
                  {isEditing ? (
                    <Input value={currentUser.phone} onChange={(e) => setCurrentUser({ ...currentUser, phone: e.target.value })} className="mt-1" placeholder="Enter phone number" />
                  ) : (
                    <p className="mt-1 text-sm text-slate-800">{currentUser.phone || "—"}</p>
                  )}
                </div>

                {/* Employee ID */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Employee ID</label>
                  {isEditing ? (
                    <Input value={currentUser.employeeId} onChange={(e) => setCurrentUser({ ...currentUser, employeeId: e.target.value.toUpperCase() })} className="mt-1 uppercase" placeholder="Enter employee ID" autoCapitalize="characters" />
                  ) : (
                    <p className="mt-1 text-sm font-mono text-slate-800">{currentUser.employeeId || "—"}</p>
                  )}
                </div>

                {/* Department */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Department</label>
                  {isEditing ? (
                    <Select value={currentUser.department} onValueChange={(val) => setCurrentUser({ ...currentUser, department: val })}>
                      <SelectTrigger className="mt-1"><SelectValue placeholder="Select department" /></SelectTrigger>
                      <SelectContent>
                        {departmentOptions.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : (
                    <p className="mt-1 text-sm text-slate-800">{currentUser.department || "—"}</p>
                  )}
                </div>

                {/* Branch */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Branch</label>
                  {isEditing ? (
                    <Select value={currentUser.branch} onValueChange={(val) => setCurrentUser({ ...currentUser, branch: val })}>
                      <SelectTrigger className="mt-1"><SelectValue placeholder="Select branch" /></SelectTrigger>
                      <SelectContent>
                        {branchOptions.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : (
                    <p className="mt-1 text-sm text-slate-800">{currentUser.branch || "—"}</p>
                  )}
                </div>

                {/* Address */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Address</label>
                  {isEditing ? (
                    <Select value={currentUser.address} onValueChange={(val) => setCurrentUser({ ...currentUser, address: val })}>
                      <SelectTrigger className="mt-1"><SelectValue placeholder="Select address" /></SelectTrigger>
                      <SelectContent>
                        {addressOptions.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : (
                    <p className="mt-1 text-sm text-slate-800">{currentUser.address || "—"}</p>
                  )}
                </div>

                {/* Role */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Role</label>
                  {isEditing ? (
                    <Select value={currentUser.role} onValueChange={(val) => setCurrentUser({ ...currentUser, role: val })}>
                      <SelectTrigger className="mt-1"><SelectValue placeholder="Select role" /></SelectTrigger>
                      <SelectContent>
                        {ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : (
                    <div className="mt-1"><span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold border ${getRoleBadge(currentUser.role)}`}>{currentUser.role}</span></div>
                  )}
                </div>

                {/* Status */}
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase">Status</label>
                  {isEditing ? (
                    <Select value={currentUser.status} onValueChange={(val) => setCurrentUser({ ...currentUser, status: val })}>
                      <SelectTrigger className="mt-1"><SelectValue placeholder="Select status" /></SelectTrigger>
                      <SelectContent>
                        {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : (
                    <div className="mt-1"><span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold border ${getStatusBadge(currentUser.status)}`}>{currentUser.status}</span></div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // =================== LIST VIEW ===================
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="relative max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input placeholder="Search by name, email, employee ID..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
          </div>
          <Select value={filterRole} onValueChange={setFilterRole}>
            <SelectTrigger className="w-[130px]"><SelectValue placeholder="Role" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Roles</SelectItem>
              {ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-[130px]"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Status</SelectItem>
              {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={handleExport}
            variant="outline"
            className="gap-2 border-slate-300 hover:bg-slate-50"
            title="Download all users as JSON"
          >
            <Download className="w-4 h-4" /> Export
          </Button>
          <Button
            onClick={() => fileInputRef.current?.click()}
            variant="outline"
            className="gap-2 border-slate-300 hover:bg-slate-50"
            title="Import users from a JSON file"
          >
            <Upload className="w-4 h-4" /> Import
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <Button onClick={handleNew} className="bg-slate-800 hover:bg-slate-700 gap-2">
            <Plus className="w-4 h-4" /> Add New User
          </Button>
        </div>
      </div>

      <span className="text-sm text-slate-500">{users.length} registered user(s)</span>

      {users.length === 0 ? (
        <Card className="text-center py-16">
          <CardContent>
            <Users className="w-16 h-16 mx-auto text-slate-300 mb-4" />
            <h3 className="text-lg font-semibold text-slate-600 mb-2">No Users Found</h3>
            <p className="text-sm text-slate-400 mb-4">Add your first user to get started</p>
            <Button onClick={handleNew} className="bg-slate-800 hover:bg-slate-700 gap-2"><Plus className="w-4 h-4" /> Add User</Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-slate-50">
                  <th className="text-left p-3 text-xs font-semibold text-slate-600">SL</th>
                  <th className="text-left p-3 text-xs font-semibold text-slate-600">Name</th>
                  <th className="text-left p-3 text-xs font-semibold text-slate-600">Email</th>
                  <th className="text-left p-3 text-xs font-semibold text-slate-600">Employee ID</th>
                  <th className="text-left p-3 text-xs font-semibold text-slate-600">Department</th>
                  <th className="text-left p-3 text-xs font-semibold text-slate-600">Role</th>
                  <th className="text-left p-3 text-xs font-semibold text-slate-600">Status</th>
                  <th className="text-center p-3 text-xs font-semibold text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user, idx) => (
                  <tr key={user.id} className="border-b hover:bg-slate-50 transition-colors">
                    <td className="p-3 text-sm">{idx + 1}</td>
                    <td className="p-3 text-sm font-medium">{user.name}</td>
                    <td className="p-3 text-sm text-slate-600">{user.email}</td>
                    <td className="p-3 text-sm font-mono">{user.employeeId || "—"}</td>
                    <td className="p-3 text-sm">{user.department || "—"}</td>
                    <td className="p-3">
                      <span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold border ${getRoleBadge(user.role)}`}>{user.role}</span>
                    </td>
                    <td className="p-3">
                      <span className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold border ${getStatusBadge(user.status)}`}>{user.status}</span>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => handleView(user)} title="View" className="h-8 w-8 p-0"><Users className="w-4 h-4 text-slate-600" /></Button>
                        <Button variant="ghost" size="sm" onClick={() => handleEdit(user)} title="Edit" className="h-8 w-8 p-0"><Edit3 className="w-4 h-4 text-blue-600" /></Button>
                        <Button variant="ghost" size="sm" onClick={() => { setDeleteId(user.id); setDeleteDialogOpen(true); }} title="Delete" className="h-8 w-8 p-0"><Trash2 className="w-4 h-4 text-red-500" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete User</DialogTitle><DialogDescription>Are you sure you want to delete this user? This action cannot be undone.</DialogDescription></DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={loading}>{loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null} Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importDialogOpen} onOpenChange={(o) => { if (!importing) setImportDialogOpen(o); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Import Users</DialogTitle>
            <DialogDescription>
              Review the users below. Click <strong>Confirm Import</strong> to add them. Existing emails will be skipped.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[50vh] overflow-y-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 sticky top-0">
                <tr className="border-b">
                  <th className="text-left p-2 font-semibold text-slate-600">SL</th>
                  <th className="text-left p-2 font-semibold text-slate-600">Name</th>
                  <th className="text-left p-2 font-semibold text-slate-600">Email</th>
                  <th className="text-left p-2 font-semibold text-slate-600">Dept</th>
                  <th className="text-left p-2 font-semibold text-slate-600">Role</th>
                </tr>
              </thead>
              <tbody>
                {importPreview.map((u, i) => (
                  <tr key={i} className="border-b hover:bg-slate-50">
                    <td className="p-2 text-slate-600">{i + 1}</td>
                    <td className="p-2 font-medium text-slate-800">{u.name}</td>
                    <td className="p-2 text-slate-600">{u.email}</td>
                    <td className="p-2 text-slate-600">{u.department || "—"}</td>
                    <td className="p-2 text-slate-600">{u.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600">
              Total: <strong>{importPreview.length}</strong> user(s)
            </span>
            {importing && (
              <span className="flex items-center gap-2 text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" /> Importing...
              </span>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setImportDialogOpen(false); setImportPreview([]); }} disabled={importing}>
              Cancel
            </Button>
            <Button onClick={handleConfirmImport} disabled={importing} className="bg-slate-800 hover:bg-slate-700 gap-2">
              {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              Confirm Import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
