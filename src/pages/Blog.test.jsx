import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Blog from "@/pages/Blog";
import * as platformBlogApi from "@/lib/platformBlogApi";

describe("Blog component dynamic CMS integration", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("1. renders loading indicator (skeletons) while API is fetching posts", () => {
    vi.spyOn(platformBlogApi, "fetchPublicBlogPosts").mockReturnValue(new Promise(() => {}));
    vi.spyOn(platformBlogApi, "fetchPublicBlogCategories").mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter initialEntries={["/blog"]}>
        <Routes>
          <Route path="/blog" element={<Blog />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByTestId("blog-loading-skeletons")).toBeTruthy();
    expect(screen.queryByText("How to Build a Successful Online Store")).toBeNull();
    expect(screen.queryByText("Why Your Online Store Needs a Strong Brand")).toBeNull();
    expect(screen.queryByText("Tips for Growing Your Online Business")).toBeNull();
  });

  it("2. renders database posts when API succeeds", async () => {
    vi.spyOn(platformBlogApi, "fetchPublicBlogPosts").mockResolvedValue({
      ok: true,
      data: {
        count: 2,
        posts: [
          {
            id: "db-1",
            title: "First Database Article",
            slug: "first-database-article",
            category: "Guides",
            excerpt: "This is a post from the database.",
            author: "Dev Team",
            read_time: "3 min read",
            published_at: "2026-11-20T10:00:00Z",
          },
          {
            id: "db-2",
            title: "Second Database Article",
            slug: "second-database-article",
            category: "E-commerce",
            excerpt: "Another post from database.",
            author: "Dev Team",
            read_time: "5 min read",
            published_at: "2026-11-21T10:00:00Z",
          },
        ],
      },
    });
    vi.spyOn(platformBlogApi, "fetchPublicBlogCategories").mockResolvedValue({
      ok: true,
      data: { categories: ["Guides", "E-commerce"] },
    });

    render(
      <MemoryRouter initialEntries={["/blog"]}>
        <Routes>
          <Route path="/blog" element={<Blog />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("First Database Article")).toBeTruthy();
    });
    expect(screen.getByText("Second Database Article")).toBeTruthy();
    expect(screen.getByText("Live platform articles")).toBeTruthy();
    expect(screen.getByText("This is a post from the database.")).toBeTruthy();
  });

  it("3. renders proper empty state when API returns empty posts list", async () => {
    vi.spyOn(platformBlogApi, "fetchPublicBlogPosts").mockResolvedValue({
      ok: true,
      data: { count: 0, posts: [] },
    });
    vi.spyOn(platformBlogApi, "fetchPublicBlogCategories").mockResolvedValue({
      ok: true,
      data: { categories: [] },
    });

    render(
      <MemoryRouter initialEntries={["/blog"]}>
        <Routes>
          <Route path="/blog" element={<Blog />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("No blog articles found")).toBeTruthy();
    });
    expect(screen.getByText("Check back soon for new insights, updates, and guides.")).toBeTruthy();
    expect(screen.queryByText("How to Build a Successful Online Store")).toBeNull();
  });

  it("4. renders error state with retry option when API fails", async () => {
    vi.spyOn(platformBlogApi, "fetchPublicBlogPosts").mockResolvedValue({
      ok: false,
      error: "Unable to reach the server. Please try again.",
    });
    vi.spyOn(platformBlogApi, "fetchPublicBlogCategories").mockResolvedValue({
      ok: false,
      error: "Categories error",
    });

    render(
      <MemoryRouter initialEntries={["/blog"]}>
        <Routes>
          <Route path="/blog" element={<Blog />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Failed to load articles")).toBeTruthy();
    });
    expect(screen.getByText("Unable to reach the server. Please try again.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /retry/i })).toBeTruthy();
    expect(screen.queryByText("How to Build a Successful Online Store")).toBeNull();
  });

  it("5. successfully retries fetching articles after initial failure", async () => {
    const postsSpy = vi
      .spyOn(platformBlogApi, "fetchPublicBlogPosts")
      .mockResolvedValueOnce({
        ok: false,
        error: "Temporary network timeout",
      })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          count: 1,
          posts: [
            {
              id: "retry-1",
              title: "Recovered Article Title",
              slug: "recovered-article-title",
              category: "Product Updates",
              excerpt: "Article fetched upon retrying.",
            },
          ],
        },
      });
    vi.spyOn(platformBlogApi, "fetchPublicBlogCategories").mockResolvedValue({
      ok: true,
      data: { categories: ["Product Updates"] },
    });

    render(
      <MemoryRouter initialEntries={["/blog"]}>
        <Routes>
          <Route path="/blog" element={<Blog />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Failed to load articles")).toBeTruthy();
    });
    expect(screen.getByText("Temporary network timeout")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /retry/i }));

    await waitFor(() => {
      expect(screen.getByText("Recovered Article Title")).toBeTruthy();
    });
    expect(postsSpy).toHaveBeenCalledTimes(2);
  });

  it("6. renders article detail view when API successfully returns post", async () => {
    vi.spyOn(platformBlogApi, "fetchPublicBlogPostBySlug").mockResolvedValue({
      ok: true,
      data: {
        id: "detail-1",
        title: "Modern Jamstack Architecture",
        slug: "modern-jamstack-architecture",
        category: "Architecture",
        excerpt: "Detailed guide on Jamstack.",
        content: "<p>Dynamic content for Jamstack architecture.</p>",
        author: "Staff Engineer",
        read_time: "7 min read",
        published_at: "2026-11-25T12:00:00Z",
      },
    });

    render(
      <MemoryRouter initialEntries={["/blog/modern-jamstack-architecture"]}>
        <Routes>
          <Route path="/blog/:slug" element={<Blog />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Modern Jamstack Architecture" })
      ).toBeTruthy();
    });
    expect(screen.getByText("Live article")).toBeTruthy();
    expect(screen.getByText("By Staff Engineer")).toBeTruthy();
    expect(screen.getByText("Dynamic content for Jamstack architecture.")).toBeTruthy();
    const backLinks = screen.getAllByRole("link", { name: /Back to all articles/i });
    expect(backLinks.length).toBeGreaterThanOrEqual(1);
  });

  it("7. renders proper not-found state when article is not found", async () => {
    vi.spyOn(platformBlogApi, "fetchPublicBlogPostBySlug").mockResolvedValue({
      ok: false,
      error: "Blog post not found.",
      status: 404,
    });

    render(
      <MemoryRouter initialEntries={["/blog/missing-article-slug"]}>
        <Routes>
          <Route path="/blog/:slug" element={<Blog />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Article not found")).toBeTruthy();
    });
    expect(
      screen.getByText("The article you are looking for does not exist or has been removed.")
    ).toBeTruthy();
    const backBtn = screen.getByRole("link", { name: /Back to TSS Shop Blog/i });
    expect(backBtn).toBeTruthy();
    expect(backBtn.getAttribute("href")).toBe("/blog");
  });

  it("8. never displays hardcoded/static posts during loading or API failure", async () => {
    // A. During list loading
    vi.spyOn(platformBlogApi, "fetchPublicBlogPosts").mockReturnValue(new Promise(() => {}));
    vi.spyOn(platformBlogApi, "fetchPublicBlogCategories").mockReturnValue(new Promise(() => {}));

    const { unmount } = render(
      <MemoryRouter initialEntries={["/blog"]}>
        <Routes>
          <Route path="/blog" element={<Blog />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.queryByText("How to Build a Successful Online Store")).toBeNull();
    expect(screen.queryByText("Why Your Online Store Needs a Strong Brand")).toBeNull();
    expect(screen.queryByText("Tips for Growing Your Online Business")).toBeNull();
    expect(screen.queryByText(/Static articles · CMS in development/i)).toBeNull();

    unmount();

    // B. During list API failure
    vi.spyOn(platformBlogApi, "fetchPublicBlogPosts").mockResolvedValue({
      ok: false,
      error: "500 Server Error",
    });
    vi.spyOn(platformBlogApi, "fetchPublicBlogCategories").mockResolvedValue({
      ok: false,
      error: "500 Server Error",
    });

    render(
      <MemoryRouter initialEntries={["/blog"]}>
        <Routes>
          <Route path="/blog" element={<Blog />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Failed to load articles")).toBeTruthy();
    });
    expect(screen.queryByText("How to Build a Successful Online Store")).toBeNull();
    expect(screen.queryByText("Why Your Online Store Needs a Strong Brand")).toBeNull();
    expect(screen.queryByText("Tips for Growing Your Online Business")).toBeNull();
    expect(screen.queryByText(/Static articles · CMS in development/i)).toBeNull();
  });
});
