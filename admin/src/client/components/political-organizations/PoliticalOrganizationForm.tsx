"use client";
import "client-only";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Input, Card, CardContent, Label, Textarea } from "@/client/components/ui";
import { SnsUrlsField } from "@/client/components/common/SnsUrlsField";
import { useUnsavedInput } from "@/client/lib/unsaved-changes";
import { PoliticalOrganizationInput } from "@/shared/models/political-organization";

interface PoliticalOrganizationFormData {
  displayName: string;
  orgName: string;
  slug: string;
  description: string;
  websiteUrl: string;
  snsUrls: string[];
}

interface PoliticalOrganizationFormProps {
  initialData?: Partial<PoliticalOrganizationFormData>;
  onSubmit: (
    data: Partial<PoliticalOrganizationFormData> &
      Pick<PoliticalOrganizationFormData, "displayName" | "slug">,
  ) => Promise<{ success: boolean; error?: string; cacheWarning?: string | null }>;
  submitButtonText: string;
  withLinks?: boolean;
}

export function PoliticalOrganizationForm({
  initialData,
  onSubmit,
  submitButtonText,
  withLinks = false,
}: PoliticalOrganizationFormProps) {
  const router = useRouter();
  const [formData, setFormData] = useState<PoliticalOrganizationFormData>({
    displayName: initialData?.displayName || "",
    orgName: initialData?.orgName || "",
    slug: initialData?.slug || "",
    description: initialData?.description || "",
    websiteUrl: initialData?.websiteUrl || "",
    snsUrls: initialData?.snsUrls ?? [],
  });
  const { markSaved } = useUnsavedInput(formData);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasRequired = PoliticalOrganizationInput.validateRequired(formData) === null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasRequired) return;

    try {
      setIsLoading(true);
      setError(null);
      const { websiteUrl, snsUrls, ...basics } = formData;
      const result = await onSubmit(withLinks ? { ...basics, websiteUrl, snsUrls } : basics);
      if (result.success) {
        const normalized = PoliticalOrganizationInput.normalize(formData);
        const savedData = {
          ...formData,
          ...normalized,
          orgName: normalized.orgName ?? "",
          description: normalized.description ?? "",
          websiteUrl: normalized.websiteUrl ?? "",
        };
        setFormData(savedData);
        markSaved(savedData);
        if (result.cacheWarning)
          toast.warning(`保存しましたが、まる見えの更新に失敗しました: ${result.cacheWarning}`);
        else toast.success(initialData ? "政治団体を更新しました" : "政治団体を作成しました");
        if (initialData) router.refresh();
        else router.push("/political-organizations");
      } else if (result.error) {
        setError(result.error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "更新に失敗しました");
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  return (
    <Card>
      <CardContent>
        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-destructive bg-destructive-hover p-3 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="displayName">
              表示名 <span className="text-destructive">*</span>
            </Label>
            <Input
              type="text"
              id="displayName"
              name="displayName"
              value={formData.displayName}
              onChange={handleInputChange}
              className="max-w-md"
              placeholder="表示名を入力してください"
              disabled={isLoading}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="orgName">正式名称（任意）</Label>
            <Input
              type="text"
              id="orgName"
              name="orgName"
              value={formData.orgName}
              onChange={handleInputChange}
              className="max-w-md"
              placeholder="正式名称を入力してください"
              disabled={isLoading}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="slug">
              スラッグ <span className="text-destructive">*</span>
            </Label>
            <Input
              type="text"
              id="slug"
              name="slug"
              value={formData.slug}
              onChange={handleInputChange}
              className="max-w-md"
              placeholder="team-mirai"
              disabled={isLoading}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">説明（任意）</Label>
            <Textarea
              id="description"
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              className="max-w-md min-h-24 resize-y"
              placeholder="政治団体の説明を入力してください"
              disabled={isLoading}
            />
          </div>

          {withLinks && (
            <fieldset className="space-y-5 border-t border-border-soft pt-5">
              <legend className="text-sm font-bold">
                公式サイト・SNS（任意・公開サイトに表示）
              </legend>
              <div className="space-y-2">
                <Label htmlFor="websiteUrl">公式サイトの URL</Label>
                <Input
                  type="url"
                  id="websiteUrl"
                  name="websiteUrl"
                  value={formData.websiteUrl}
                  onChange={handleInputChange}
                  className="max-w-md"
                  placeholder="https://"
                  disabled={isLoading}
                />
              </div>
              <SnsUrlsField
                urls={formData.snsUrls}
                disabled={isLoading}
                onChange={(snsUrls) => setFormData((prev) => ({ ...prev, snsUrls }))}
              />
            </fieldset>
          )}

          <div className="flex gap-3">
            <Button type="submit" disabled={isLoading || !hasRequired}>
              {isLoading ? "処理中..." : submitButtonText}
            </Button>

            {!initialData && (
              <Button variant="outline" asChild>
                <Link href="/political-organizations">キャンセル</Link>
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
